// src/components/Table/TableRow.tsx
import React from "react";
import type { TableRowData } from "./tableTypes";

interface RowProps {
  type: "general" | "resumen" | "rendimiento" | "operators";
  row: TableRowData;
  onClick?: () => void;
}
const TableRow: React.FC<RowProps> = ({ type, row, onClick }) => {

  const baseRowClass = `hover:bg-background-primary text-sm transition-colors ${onClick ? "cursor-pointer" : ""}`;
  const cellClass = "px-3 py-2.5 border-b border-border-card";

  // --- Caso para la tabla General ---
  if (type === "general") {
    return (
      <tr className={baseRowClass} onClick={onClick}>
        <td className={cellClass}>{row.fecha}</td>
        <td className={cellClass}>{row.codigo}</td>
        <td className={cellClass}>{row.descripcion}</td>
        <td className={cellClass}>{row.tipo}</td>
        <td className={cellClass}>{row.lote}</td>
        <td className={cellClass}>{row.actividad}</td>
        <td className={`${cellClass} text-right`}>{row.produccion}</td>
        <td className={`${cellClass} text-right`}>{row.personas}</td>
        <td className={`${cellClass} text-right`}>{row.cantidad}</td>
        <td className={`${cellClass} text-right font-mono`}>{row.duracion}</td>
        <td className={`${cellClass} text-right font-mono`}>{row.horas}</td>
        <td className={`${cellClass} text-right font-mono`}>{row.rendimiento_calculado != null ? row.rendimiento_calculado.toFixed(4) : ""}</td>
      </tr>
    );
  }

  // --- Caso para la tabla de Resumen ---
  if (type === "resumen") {
    return (
      <tr className={baseRowClass} onClick={onClick}>
        <td className={cellClass}>{row.codigo}</td>
        <td className={cellClass}>{row.descripcion}</td>
        <td className={cellClass}>{row.tipo}</td>
        <td className={`${cellClass} text-right`}>{row.sumaTotalHoras}</td>
        <td className={`${cellClass} text-right`}>{row.sumCantidad}</td>
        <td className={`${cellClass} text-right`}>{row.promTiempoProducto}</td>
        <td className={`${cellClass} text-right`}>{row.numeroPersonas}</td>
        <td className={`${cellClass} text-right`}>{row.totalTiempoReal}</td>
        <td className={`${cellClass} text-right font-mono`}>{row.rendimiento_calculado != null ? row.rendimiento_calculado.toFixed(4) : ""}</td>
        <td className={`${cellClass} text-right font-mono`}>{row.rendimiento_sistema != null ? row.rendimiento_sistema : ""}</td>
      </tr>
    );
  }

  // --- Caso para la tabla de Operarios ---
  if (type === "operators") {
    const completionRate = row.completion_rate ?? 0;
    const rateColor = completionRate >= 85 ? 'text-green-600' : completionRate >= 60 ? 'text-yellow-600' : 'text-red-600';
    const productivity = row.real_productivity;

    return (
      <tr className={baseRowClass} onClick={onClick}>
        <td className={`${cellClass} font-bold`}>{row.operator_name || row.username || ""}</td>
        <td className={cellClass}>{row.job_title || ""}</td>
        <td className={cellClass}>{row.teams || ""}</td>
        <td className={`${cellClass} text-right`}>{row.active_days || 0}</td>
        <td className={`${cellClass} text-right`}>{row.completed_tasks || 0}</td>
        <td className={`${cellClass} text-right`}>{row.total_real_quantity || 0}</td>
        <td className={`${cellClass} text-right font-mono`}>{row.total_real_minutes || 0}</td>
        <td className={`${cellClass} text-right font-bold ${rateColor}`}>
          {completionRate.toFixed(1)}%
        </td>
        <td className={`${cellClass} text-right font-mono`}>
          {productivity != null ? productivity.toFixed(2) : ""}
        </td>
      </tr>
    );
  }

  // --- Caso para la tabla de Rendimiento ---
  const rend = row.rendimiento;
  const rendColor = rend !== null && rend !== undefined
    ? (rend >= 85 ? 'text-green-600 font-bold' : rend >= 60 ? 'text-yellow-600 font-bold' : 'text-red-600 font-bold')
    : 'text-subtitle';
  const formatTime = (val: string | null | undefined) => {
    if (!val) return "";
    if (val.includes("T")) return val.slice(11, 19);
    if (val.length >= 8) return val.slice(0, 8);
    return val;
  };

  return (
    <tr className={baseRowClass} onClick={onClick}>
      <td className={`${cellClass} font-bold`}>{row.equipo || ""}</td>
      <td className={cellClass}>{row.codigo || ""}</td>
      <td className={cellClass}>{row.description || ""}</td>
      <td className={cellClass}>{row.material || ""}</td>
      <td className={cellClass}>{row.lote || ""}</td>
      <td className={`${cellClass} text-right`}>{row.cantidad_planificada ?? ""}</td>
      <td className={`${cellClass} text-right`}>{row.cantidad_real ?? ""}</td>
      <td className={`${cellClass} text-center text-xs`}>{formatTime(row.inicio_planificado)}</td>
      <td className={`${cellClass} text-center text-xs`}>{formatTime(row.final_planificado)}</td>
      <td className={`${cellClass} text-right font-mono`}>{row.tiempo_planificado ?? ""}</td>
      <td className={`${cellClass} text-center text-xs`}>{formatTime(row.inicio_real)}</td>
      <td className={`${cellClass} text-center text-xs`}>{formatTime(row.final_real)}</td>
      <td className={`${cellClass} text-right font-mono`}>{row.tiempo_real != null ? row.tiempo_real.toFixed(2) : ""}</td>
      <td className={`${cellClass} text-right ${rendColor}`}>
        {rend != null ? `${rend.toFixed(2)}%` : ""}
      </td>
      <td className={`${cellClass} text-xs max-w-[150px] truncate`} title={row.comentarios || ""}>
        {row.comentarios || ""}
      </td>
    </tr>
  );
};

export default TableRow;
