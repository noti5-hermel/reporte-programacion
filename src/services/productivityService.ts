import { REPORTS_API_URL, fetchWithAuth } from "../config/api";

export interface TaskPerformanceGroupItem {
  code: string;
  description: string;
  type: string;
  sum_hours: number | null;
  sum_quantity: number | null;
  avg_time_per_product: number | null;
  people: number;
  final_metric: number | null;
  rendimiento_calculado?: number | null;
  rendimiento_sistema?: number | null;
  [key: string]: unknown;
}

/** Filas ya transformadas que consume la tabla de Resumen. */
export interface ResumenRow {
  codigo: string;
  descripcion: string;
  tipo: string;
  sumaTotalHoras: number | null;
  sumCantidad: number | null;
  promTiempoProducto: number | null;
  numeroPersonas: number;
  totalTiempoReal: number | null;
  rendimiento_calculado?: number | null;
  rendimiento_sistema?: number | null;
  [key: string]: unknown;
}

export interface TaskPerformanceGroupDetailItem {
  fecha: string;
  codigo: string;
  descripcion: string;
  lote: string;
  tipo: string;
  actividad: string;
  personas: number;
  cantidad: number;
  duracion_min: number;
  horas: number;
  rendimiento: number | null;
  incluido: boolean;
}

export const productivityService = {
  async getTaskPerformanceGroup(year?: number | null, month?: number | null): Promise<TaskPerformanceGroupItem[]> {
    let url = `${REPORTS_API_URL}/api/v1/reports/task-performance-group`;
    
    const params = new URLSearchParams();
    if (year !== undefined && year !== null) {
      params.append("year", year.toString());
    }
    if (month !== undefined && month !== null) {
      params.append("month", month.toString());
    }
    
    if (params.toString()) {
      url += `?${params.toString()}`;
    }

    const response = await fetchWithAuth(url);

    if (!response.ok) {
      throw new Error("Failed to fetch task performance group data");
    }

    return response.json();
  },

  async getTaskPerformanceGroupDetail(
    year?: number | null,
    month?: number | null,
    code?: string,
    type?: string,
    people?: number | null,
  ): Promise<TaskPerformanceGroupDetailItem[]> {
    const params = new URLSearchParams();
    if (year !== undefined && year !== null) params.append("year", year.toString());
    if (month !== undefined && month !== null) params.append("month", month.toString());
    if (code) params.append("code", code);
    if (type) params.append("type", type);
    if (people !== undefined && people !== null) params.append("people", String(people));

    const response = await fetchWithAuth(
      `${REPORTS_API_URL}/api/v1/reports/task-performance-group/detail?${params.toString()}`
    );

    if (!response.ok) {
      throw new Error("Failed to fetch task performance group detail");
    }

    return response.json();
  },

  async syncExternalProduction(code: string, type: string, performance: number): Promise<unknown> {
    const response = await fetchWithAuth(
      `${REPORTS_API_URL}/api/v1/reports/task-performance-group/sync`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, type, performance }),
      }
    );

    if (!response.ok) {
      const errData = await response.json().catch(() => null);
      throw new Error(errData?.detail || "Error al actualizar la información externa");
    }

    return response.json();
  },
};
