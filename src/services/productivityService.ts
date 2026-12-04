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
  operation_id: string;
}

export interface InclusionOverride {
  operation_id: string;
  included: boolean;
}

export interface ExternalProduction {
  id: string;
  codeCatalogId?: string;
  activityId?: string;
  activityName?: string;
  activityType?: string;
  quantity: number | null;
  time: string | null;
  people: number | null;
  performance: number | null;
  material: string | null;
  presentation: string | null;
  useful_life: string | null;
  verified: boolean | null;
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

  async setTaskPerformanceGroupInclusion(overrides: InclusionOverride[]): Promise<{ updated: number }> {
    const response = await fetchWithAuth(
      `${REPORTS_API_URL}/api/v1/reports/task-performance-group/detail/inclusion`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ overrides }),
      }
    );

    if (!response.ok) {
      const errData = await response.json().catch(() => null);
      throw new Error(errData?.detail || "Error al guardar la selección de registros");
    }

    return response.json();
  },

  async clearTaskPerformanceGroupInclusion(operationIds: string[]): Promise<{ removed: number }> {
    const response = await fetchWithAuth(
      `${REPORTS_API_URL}/api/v1/reports/task-performance-group/detail/inclusion`,
      {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operation_ids: operationIds }),
      }
    );

    if (!response.ok) {
      const errData = await response.json().catch(() => null);
      throw new Error(errData?.detail || "Error al restablecer la selección de registros");
    }

    return response.json();
  },

  async getExternalProduction(code: string, type: string): Promise<ExternalProduction> {
    const params = new URLSearchParams({ code, type });
    const response = await fetchWithAuth(
      `${REPORTS_API_URL}/api/v1/reports/task-performance-group/external?${params.toString()}`
    );

    if (!response.ok) {
      const errData = await response.json().catch(() => null);
      throw new Error(errData?.detail || "Error al obtener la información externa");
    }

    return response.json();
  },

  async updateExternalProduction(
    productionId: string,
    payload: Partial<Omit<ExternalProduction, "id" | "codeCatalogId" | "activityId" | "activityName" | "activityType">>
  ): Promise<ExternalProduction> {
    const response = await fetchWithAuth(
      `${REPORTS_API_URL}/api/v1/reports/task-performance-group/external/${productionId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );

    if (!response.ok) {
      const errData = await response.json().catch(() => null);
      throw new Error(errData?.detail || "Error al actualizar la información externa");
    }

    return response.json();
  },
};
