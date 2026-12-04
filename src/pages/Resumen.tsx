import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { DataTable } from "../components/Table";
import { SearchBar } from "../components/SearchBar/SearchBar";
import { productivityService, type ResumenRow, type TaskPerformanceGroupDetailItem, type TaskPerformanceGroupItem, type ExternalProduction } from "../services/productivityService";
import { useReportPermissions } from "../hooks/useReportPermissions";
import { useTableSort } from "../hooks/useTableSort";
import { useAuth } from "../hooks/useAuth";
import NoAccess from "../components/NoAccess";

function transformGroupRows(result: TaskPerformanceGroupItem[]): ResumenRow[] {
  const transformed = Array.isArray(result)
    ? result.map((item) => ({
        codigo: item.code,
        descripcion: item.description,
        tipo: item.type,
        sumaTotalHoras: item.sum_hours,
        sumCantidad: item.sum_quantity,
        promTiempoProducto: item.avg_time_per_product,
        numeroPersonas: item.people,
        totalTiempoReal: item.final_metric,
        rendimiento_calculado: item.rendimiento_calculado,
        rendimiento_sistema: item.rendimiento_sistema,
      }))
    : [];
  return transformed.filter((item) => {
    const tipoOk = String(item.tipo ?? "").trim() !== "";
    const rendimientoOk =
      item.rendimiento_calculado !== null &&
      item.rendimiento_calculado !== undefined &&
      String(item.rendimiento_calculado).trim() !== "";
    const cantidadOk = Number(item.sumCantidad) !== 0;
    return tipoOk && rendimientoOk && cantidadOk;
  });
}

export default function Resumen() {
  const allowed = useReportPermissions();
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const [data, setData] = useState<ResumenRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedYear, setSelectedYear] = useState<number | null>(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number | null>(new Date().getMonth() + 1);
  const [showDiff25, setShowDiff25] = useState(false);
  const { sortColumn, sortDirection, handleSortChange } = useTableSort();
  const requestIdRef = useRef(0);

  const [selectedRow, setSelectedRow] = useState<ResumenRow | null>(null);
  const [detailData, setDetailData] = useState<TaskPerformanceGroupDetailItem[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const detailRequestIdRef = useRef(0);
  const [refreshingDetail, setRefreshingDetail] = useState(false);
  const [refreshNotice, setRefreshNotice] = useState("");
  const [savingInclusion, setSavingInclusion] = useState(false);
  const [externalData, setExternalData] = useState<ExternalProduction | null>(null);
  const [externalForm, setExternalForm] = useState({
    quantity: "",
    time: "",
    people: "",
    performance: "",
    material: "",
    presentation: "",
    useful_life: "",
    verified: false,
  });
  const [savingExternal, setSavingExternal] = useState(false);

  const loadGroupData = useCallback(async (silent = false) => {
    const requestId = ++requestIdRef.current;
    if (!silent) setLoading(true);
    setError("");
    try {
      const result = await productivityService.getTaskPerformanceGroup(selectedYear, selectedMonth);
      if (requestId !== requestIdRef.current) return;
      setData(transformGroupRows(result));
    } catch {
      if (requestId !== requestIdRef.current) return;
      setError("Error fetching data");
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [selectedYear, selectedMonth]);

  useEffect(() => {
    if (allowed === null || !allowed.has("resumen")) return;
    loadGroupData();
  }, [allowed, loadGroupData]);

  const loadDetail = async (row: ResumenRow, silent = false) => {
    if (!silent) {
      setDetailData([]);
      setDetailError("");
      setDetailLoading(true);
    } else {
      setRefreshingDetail(true);
      setDetailError("");
    }
    const requestId = ++detailRequestIdRef.current;
    try {
      const result = await productivityService.getTaskPerformanceGroupDetail(
        selectedYear,
        selectedMonth,
        row.codigo,
        row.tipo,
        row.numeroPersonas,
      );
      if (requestId !== detailRequestIdRef.current) return;
      setDetailData(Array.isArray(result) ? result : []);
    } catch {
      if (requestId !== detailRequestIdRef.current) return;
      setDetailError("Error al cargar el detalle");
    } finally {
      if (requestId === detailRequestIdRef.current) {
        setDetailLoading(false);
        setRefreshingDetail(false);
      }
    }
  };

  const handleRowClick = async (row: ResumenRow) => {
    setSelectedRow(row);
    setRefreshNotice("");
    await loadDetail(row);
  };

  const applyInclusionOverrides = async (overrides: { operation_id: string; included: boolean }[]) => {
    if (!selectedRow || savingInclusion || overrides.length === 0) return;
    const previous = detailData;
    const changes = new Map(overrides.map((item) => [item.operation_id, item.included]));
    setSavingInclusion(true);
    setRefreshNotice("");
    setDetailData((rows) =>
      rows.map((row) =>
        changes.has(row.operation_id) ? { ...row, incluido: changes.get(row.operation_id)! } : row
      )
    );
    try {
      await productivityService.setTaskPerformanceGroupInclusion(overrides);
      await loadGroupData(true);
      await loadDetail(selectedRow, true);
    } catch (err) {
      setDetailData(previous);
      setRefreshNotice(err instanceof Error ? err.message : "Error al guardar la selección de registros.");
    } finally {
      setSavingInclusion(false);
    }
  };

  const handleToggleIncluded = (item: TaskPerformanceGroupDetailItem, included: boolean) => {
    void applyInclusionOverrides([{ operation_id: item.operation_id, included }]);
  };

  const handleSetAllIncluded = (included: boolean) => {
    const overrides = detailData
      .filter((row) => row.incluido !== included)
      .map((row) => ({ operation_id: row.operation_id, included }));
    void applyInclusionOverrides(overrides);
  };

  const includedSummary = useMemo(() => {
    const included = detailData.filter((d) => d.incluido);
    const sumCantidad = included.reduce((sum, row) => sum + (Number(row.cantidad) || 0), 0);
    const sumHoras = included.reduce((sum, row) => sum + (Number(row.horas) || 0), 0);
    return {
      count: included.length,
      sumCantidad,
      sumHoras,
      rendimiento: sumHoras > 0 ? sumCantidad / sumHoras : null,
    };
  }, [detailData]);

  const handleResetInclusions = async () => {
    if (!selectedRow || savingInclusion) return;
    const operationIds = detailData.map((row) => row.operation_id).filter(Boolean);
    if (operationIds.length === 0) return;
    setSavingInclusion(true);
    setRefreshNotice("");
    try {
      await productivityService.clearTaskPerformanceGroupInclusion(operationIds);
      await loadGroupData(true);
      await loadDetail(selectedRow, true);
    } catch (err) {
      setRefreshNotice(err instanceof Error ? err.message : "Error al restablecer la selección de registros.");
    } finally {
      setSavingInclusion(false);
    }
  };

  const closeDetail = () => {
    detailRequestIdRef.current += 1;
    setSelectedRow(null);
    setDetailData([]);
    setDetailError("");
    setDetailLoading(false);
    setRefreshingDetail(false);
    setSavingInclusion(false);
    setRefreshNotice("");
    setExternalData(null);
    setSavingExternal(false);
  };

  const handleRefreshDetail = async () => {
    if (!selectedRow) return;
    setRefreshingDetail(true);
    setRefreshNotice("");
    try {
      const data = await productivityService.getExternalProduction(selectedRow.codigo, selectedRow.tipo);
      setExternalData(data);
      setExternalForm({
        quantity: data.quantity != null ? String(data.quantity) : "",
        time: data.time ?? "",
        people: data.people != null ? String(data.people) : "",
        performance: data.performance != null ? String(data.performance) : "",
        material: data.material ?? "",
        presentation: data.presentation ?? "",
        useful_life: data.useful_life ?? "",
        verified: Boolean(data.verified),
      });
    } catch (err) {
      setRefreshNotice(err instanceof Error ? err.message : "Error al cargar la información externa.");
    } finally {
      setRefreshingDetail(false);
    }
  };

  const handleSaveExternal = async () => {
    if (!selectedRow || !externalData) return;
    setSavingExternal(true);
    setRefreshNotice("");
    try {
      await productivityService.updateExternalProduction(externalData.id, {
        quantity: externalForm.quantity !== "" ? Number(externalForm.quantity) : undefined,
        time: externalForm.time !== "" ? externalForm.time : undefined,
        people: externalForm.people !== "" ? Number(externalForm.people) : undefined,
        performance: externalForm.performance !== "" ? Number(externalForm.performance) : undefined,
        material: externalForm.material !== "" ? externalForm.material : undefined,
        presentation: externalForm.presentation !== "" ? externalForm.presentation : undefined,
        useful_life: externalForm.useful_life !== "" ? externalForm.useful_life : undefined,
        verified: externalForm.verified,
      });
      setExternalData(null);
      setRefreshNotice("Información actualizada correctamente en CodeManager.");
      await loadDetail(selectedRow, true);
    } catch (err) {
      setRefreshNotice(err instanceof Error ? err.message : "Error al actualizar la información externa.");
    } finally {
      setSavingExternal(false);
    }
  };

  const filteredData = useMemo(() => {
    let result = data;

    if (showDiff25) {
      result = result.filter((item) => {
        const calc = Number(item.rendimiento_calculado);
        const sist = Number(item.rendimiento_sistema);
        if (!Number.isFinite(calc) || !Number.isFinite(sist) || sist === 0) return false;
        const diffPct = Math.abs((calc - sist) / sist) * 100;
        return diffPct >= 25;
      });
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter((item) =>
        Object.values(item).some((value) =>
          String(value).toLowerCase().includes(q)
        )
      );
    }

    return result;
  }, [data, searchQuery, showDiff25]);

  if (allowed === null) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-button-primary"></div>
      </div>
    );
  }

  if (!allowed.has("resumen")) {
    return (
      <NoAccess description="No tienes permisos para ver el reporte resumido. Solicita al administrador que te brinde acceso." />
    );
  }

  const handleClearFilters = () => {
    setSelectedYear(null);
    setSelectedMonth(null);
    setShowDiff25(false);
    setSearchQuery("");
    setError("");
  };

  const handleExport = async () => {
    try {
      // xlsx solo se carga cuando el usuario exporta.
      const XLSX = await import("xlsx");
      const dataToExport = filteredData.map(item => ({
        'Código': item.codigo,
        'Descripción': item.descripcion,
        'Tipo': item.tipo,
        'Número de Personas': item.numeroPersonas,
        'Total Tiempo Real': item.totalTiempoReal,
        'Rendimiento Calculado': item.rendimiento_calculado,
        'Rendimiento Sistema': item.rendimiento_sistema,
      }));

      const worksheet = XLSX.utils.json_to_sheet(dataToExport);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Resumen");
      XLSX.writeFile(workbook, "Resumen.xlsx");
    } catch {
      setError("Error al generar el Excel");
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="bg-background-secondary border border-border-card rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <h1 className="text-2xl font-black tracking-tight text-title">Resumen por Producto</h1>
        <button
          onClick={handleExport}
          className="flex items-center gap-2 bg-button-primary hover:bg-button-primary-hover text-white font-bold px-6 py-2.5 rounded-xl shadow-btn-glow hover:shadow-btn-glow-hover transition-all duration-200"
        >
          Exportar a Excel
        </button>
      </div>
      <div className="bg-background-secondary border border-border-card rounded-2xl p-4 sm:p-5 shadow-sm flex flex-wrap items-end gap-4">
        <div className="flex-grow max-w-xs">
          <SearchBar
            searchQuery={searchQuery}
            onSearchChange={(query) => {
              setError("");
              setSearchQuery(query);
            }}
          />
        </div>
        <div className="flex flex-col">
          <label htmlFor="year-select" className="text-sm font-bold text-title mb-2">Año</label>
          <select
            id="year-select"
            value={selectedYear || ""}
            onChange={(e) => setSelectedYear(e.target.value ? parseInt(e.target.value) : null)}
            className="px-3 py-2.5 bg-background-primary border border-border-card rounded-xl text-sm font-bold text-title focus:ring-2 focus:ring-button-primary/20 focus:border-button-primary outline-none transition-all"
          >
            <option value="">Todos</option>
            {Array.from({ length: 11 }, (_, i) => 2020 + i).map((year) => (
              <option key={year} value={year}>{year}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-col">
          <label htmlFor="month-select" className="text-sm font-bold text-title mb-2">Mes</label>
          <select
            id="month-select"
            value={selectedMonth || ""}
            onChange={(e) => setSelectedMonth(e.target.value ? parseInt(e.target.value) : null)}
            className="px-3 py-2.5 bg-background-primary border border-border-card rounded-xl text-sm font-bold text-title focus:ring-2 focus:ring-button-primary/20 focus:border-button-primary outline-none transition-all"
          >
            <option value="">Todos</option>
            {['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'].map((name, index) => (
              <option key={index + 1} value={index + 1}>{name}</option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 px-3 py-2.5 bg-background-primary border border-border-card rounded-xl text-sm font-bold text-title cursor-pointer select-none">
          <input
            type="checkbox"
            checked={showDiff25}
            onChange={(e) => {
              setError("");
              setShowDiff25(e.target.checked);
            }}
            className="h-4 w-4 rounded border-border-card text-button-primary focus:ring-button-primary/20"
          />
          Diferencia ≥ 25% (calc. vs sistema)
        </label>
        <button
          onClick={handleClearFilters}
          className="flex items-center gap-2 px-4 py-2.5 bg-background-primary border border-border-card text-title font-bold rounded-xl hover:bg-background-secondary transition-all text-sm shadow-sm"
        >
          Limpiar Filtros
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-button-primary"></div>
        </div>
      ) : error ? (
        <div className="bg-red-50 text-red-600 p-4 rounded-xl border border-red-100 font-bold text-sm">{error}</div>
      ) : (
        <>
          <p className="text-sm font-bold text-subtitle">
            Los rendimientos atípicos se excluyen automáticamente por producto (mediana ± 3 MAD).
          </p>
          <p className="text-xs font-bold text-subtitle">Haz clic en una fila para ver los datos usados en el cálculo.</p>
          <DataTable
            type="resumen"
            data={filteredData}
            sortColumn={sortColumn}
            sortDirection={sortDirection}
            onSortChange={handleSortChange}
            searchQuery={searchQuery}
            searchCodeKey="codigo"
            onRowClick={(row) => handleRowClick(row as ResumenRow)}
          />

          {selectedRow && (
            <div
              className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
              onClick={closeDetail}
              role="dialog"
              aria-modal="true"
            >
              <div
                className="bg-background-secondary border border-border-card rounded-2xl shadow-xl w-full max-w-6xl max-h-[85vh] overflow-hidden flex flex-col"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="p-4 sm:p-5 border-b border-border-card flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-black text-title">Detalle del cálculo</h2>
                    <p className="text-sm text-subtitle font-bold">
                      {selectedRow.codigo} · {selectedRow.descripcion} · {selectedRow.tipo} · {selectedRow.numeroPersonas} persona(s)
                    </p>
                    <p className="text-xs text-subtitle mt-1">
                      Periodo: {selectedMonth ? `${['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'][selectedMonth - 1]} ` : ""}{selectedYear || "Todos"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {isAdmin && (
                      <button
                        onClick={handleRefreshDetail}
                        disabled={detailLoading || refreshingDetail}
                        className="px-3 py-2 rounded-xl border border-border-card text-sm font-bold text-title hover:bg-background-primary disabled:opacity-50"
                      >
                        {refreshingDetail ? "Actualizando..." : "Actualizar información"}
                      </button>
                    )}
                    <button
                      onClick={closeDetail}
                      className="px-3 py-2 rounded-xl border border-border-card text-sm font-bold text-title hover:bg-background-primary"
                    >
                      Cerrar
                    </button>
                  </div>
                </div>

                <div className="p-4 sm:p-5 overflow-auto">
                  {refreshNotice && (
                    <div className="mb-3 bg-amber-50 text-amber-800 p-3 rounded-xl border border-amber-100 text-sm font-bold">
                      {refreshNotice}
                    </div>
                  )}
                  {externalData && (
                    <div className="mb-4 p-4 rounded-xl border border-border-card bg-background-primary">
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="text-sm font-black text-title">
                          Editar producción en CodeManager ({externalData.activityName || selectedRow.tipo})
                        </h3>
                        <button
                          onClick={() => setExternalData(null)}
                          className="text-xs font-bold text-subtitle hover:text-title"
                        >
                          Cancelar
                        </button>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                        <label className="flex flex-col gap-1">
                          <span className="text-xs font-bold text-subtitle">Cantidad</span>
                          <input
                            type="number"
                            step="any"
                            value={externalForm.quantity}
                            onChange={(e) => setExternalForm((f) => ({ ...f, quantity: e.target.value }))}
                            className="px-2.5 py-1.5 rounded-lg border border-border-card bg-background-secondary text-title"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-xs font-bold text-subtitle">Tiempo</span>
                          <input
                            type="text"
                            value={externalForm.time}
                            onChange={(e) => setExternalForm((f) => ({ ...f, time: e.target.value }))}
                            className="px-2.5 py-1.5 rounded-lg border border-border-card bg-background-secondary text-title"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-xs font-bold text-subtitle">Personas</span>
                          <input
                            type="number"
                            value={externalForm.people}
                            onChange={(e) => setExternalForm((f) => ({ ...f, people: e.target.value }))}
                            className="px-2.5 py-1.5 rounded-lg border border-border-card bg-background-secondary text-title"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-xs font-bold text-subtitle">Rendimiento</span>
                          <input
                            type="number"
                            step="any"
                            value={externalForm.performance}
                            onChange={(e) => setExternalForm((f) => ({ ...f, performance: e.target.value }))}
                            className="px-2.5 py-1.5 rounded-lg border border-border-card bg-background-secondary text-title"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-xs font-bold text-subtitle">Material</span>
                          <input
                            type="text"
                            value={externalForm.material}
                            onChange={(e) => setExternalForm((f) => ({ ...f, material: e.target.value }))}
                            className="px-2.5 py-1.5 rounded-lg border border-border-card bg-background-secondary text-title"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-xs font-bold text-subtitle">Presentación</span>
                          <input
                            type="text"
                            value={externalForm.presentation}
                            onChange={(e) => setExternalForm((f) => ({ ...f, presentation: e.target.value }))}
                            className="px-2.5 py-1.5 rounded-lg border border-border-card bg-background-secondary text-title"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-xs font-bold text-subtitle">Vida útil</span>
                          <input
                            type="text"
                            value={externalForm.useful_life}
                            onChange={(e) => setExternalForm((f) => ({ ...f, useful_life: e.target.value }))}
                            className="px-2.5 py-1.5 rounded-lg border border-border-card bg-background-secondary text-title"
                          />
                        </label>
                        <label className="flex items-center gap-2 pt-5">
                          <input
                            type="checkbox"
                            checked={externalForm.verified}
                            onChange={(e) => setExternalForm((f) => ({ ...f, verified: e.target.checked }))}
                          />
                          <span className="text-xs font-bold text-subtitle">Verificado</span>
                        </label>
                      </div>
                      <div className="mt-3 flex justify-end gap-2">
                        <button
                          onClick={handleSaveExternal}
                          disabled={savingExternal}
                          className="px-4 py-1.5 rounded-xl bg-button-primary text-white text-sm font-bold disabled:opacity-50"
                        >
                          {savingExternal ? "Guardando..." : "Guardar cambios"}
                        </button>
                      </div>
                    </div>
                  )}
                  {detailLoading ? (
                    <div className="flex items-center justify-center py-12">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-button-primary"></div>
                    </div>
                  ) : detailError ? (
                    <div className="bg-red-50 text-red-600 p-4 rounded-xl border border-red-100 font-bold text-sm">{detailError}</div>
                  ) : (
                    <>
                      <div className="mb-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="rounded-xl border border-border-card bg-background-primary px-3 py-2">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-subtitle">Rendimiento (incluidos)</p>
                          <p className="text-lg font-black text-title">
                            {includedSummary.rendimiento != null ? includedSummary.rendimiento.toFixed(4) : "—"}
                          </p>
                        </div>
                        <div className="rounded-xl border border-border-card bg-background-primary px-3 py-2">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-subtitle">Cantidad incluida</p>
                          <p className="text-lg font-black text-title">{includedSummary.sumCantidad.toLocaleString()}</p>
                        </div>
                        <div className="rounded-xl border border-border-card bg-background-primary px-3 py-2">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-subtitle">Horas incluidas</p>
                          <p className="text-lg font-black text-title">{includedSummary.sumHoras.toFixed(2)}</p>
                        </div>
                        <div className="rounded-xl border border-border-card bg-background-primary px-3 py-2">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-subtitle">Registros incluidos</p>
                          <p className="text-lg font-black text-title">{includedSummary.count} / {detailData.length}</p>
                        </div>
                      </div>
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="text-sm text-subtitle font-bold">
                          {detailData.filter((d) => !d.incluido).length} excluidas
                          {savingInclusion && <span className="ml-2 text-button-primary">Guardando...</span>}
                        </div>
                        {isAdmin && (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              onClick={() => handleSetAllIncluded(true)}
                              disabled={savingInclusion || detailData.length === 0}
                              className="px-3 py-1.5 rounded-lg border border-border-card text-xs font-bold text-title hover:bg-background-primary disabled:opacity-50"
                            >
                              Incluir todas
                            </button>
                            <button
                              onClick={() => handleSetAllIncluded(false)}
                              disabled={savingInclusion || detailData.length === 0}
                              className="px-3 py-1.5 rounded-lg border border-border-card text-xs font-bold text-title hover:bg-background-primary disabled:opacity-50"
                            >
                              Excluir todas
                            </button>
                            <button
                              onClick={handleResetInclusions}
                              disabled={savingInclusion || detailData.length === 0}
                              className="px-3 py-1.5 rounded-lg border border-border-card text-xs font-bold text-title hover:bg-background-primary disabled:opacity-50"
                            >
                              Restablecer automático
                            </button>
                          </div>
                        )}
                      </div>
                      {isAdmin && (
                        <p className="mb-3 text-xs text-subtitle">
                          Las marcas manuales tienen prioridad sobre el filtro automático (mediana ± 3 MAD) y se aplican al resumen, la tabla y la exportación.
                        </p>
                      )}
                      <div className="overflow-x-auto border border-border-card rounded-xl">
                        <table className="min-w-full border-collapse text-sm">
                          <thead className="bg-background-primary text-subtitle text-xs uppercase tracking-wider">
                            <tr>
                              <th className="px-3 py-2 text-left font-bold">Fecha</th>
                              <th className="px-3 py-2 text-left font-bold">Lote</th>
                              <th className="px-3 py-2 text-left font-bold">Actividad</th>
                              <th className="px-3 py-2 text-right font-bold">Cantidad</th>
                              <th className="px-3 py-2 text-right font-bold">Duración (min)</th>
                              <th className="px-3 py-2 text-right font-bold">Horas</th>
                              <th className="px-3 py-2 text-right font-bold">Rendimiento</th>
                              <th className="px-3 py-2 text-center font-bold">Incluido</th>
                            </tr>
                          </thead>
                          <tbody>
                            {detailData.map((item, idx) => (
                              <tr key={item.operation_id || idx} className={`border-b border-border-card ${item.incluido ? "" : "bg-red-50/50 text-subtitle"}`}>
                                <td className="px-3 py-2">{item.fecha ? String(item.fecha).slice(0, 10) : ""}</td>
                                <td className="px-3 py-2">{item.lote || ""}</td>
                                <td className="px-3 py-2">{item.actividad || ""}</td>
                                <td className="px-3 py-2 text-right">{item.cantidad ?? ""}</td>
                                <td className="px-3 py-2 text-right">{item.duracion_min ?? ""}</td>
                                <td className="px-3 py-2 text-right">{item.horas ?? ""}</td>
                                <td className="px-3 py-2 text-right font-mono">{item.rendimiento != null ? Number(item.rendimiento).toFixed(4) : ""}</td>
                                <td className="px-3 py-2 text-center font-bold">
                                  {isAdmin ? (
                                    <input
                                      type="checkbox"
                                      checked={item.incluido}
                                      disabled={savingInclusion}
                                      onChange={(e) => handleToggleIncluded(item, e.target.checked)}
                                      aria-label={`Incluir operación del ${item.fecha ? String(item.fecha).slice(0, 10) : "registro"} en el cálculo`}
                                      className="h-4 w-4 rounded border-border-card text-button-primary focus:ring-button-primary/20 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                                    />
                                  ) : item.incluido ? "Sí" : "No"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
