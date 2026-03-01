import axios from "axios";

const api = axios.create({
  baseURL: "http://localhost:8000",
  headers: {
    "Content-Type": "application/json",
  },
});

export function getDashboardSummary() {
  return api.get("/api/dashboard/summary").then((res) => res.data);
}

export function getRecentSales() {
  return api.get("/api/dashboard/recent-sales").then((res) => res.data);
}

export function getInventory(params = {}) {
  return api
    .get("/api/inventory/", {
      params,
    })
    .then((res) => res.data);
}

export function getInventorySummary() {
  return api.get("/api/inventory/summary").then((res) => res.data);
}

export function addMedicine(data) {
  return api.post("/api/inventory/", data).then((res) => res.data);
}

export function updateMedicine(id, data) {
  return api.put(`/api/inventory/${id}`, data).then((res) => res.data);
}

export function markMedicine(id, status) {
  return api
    .patch(`/api/inventory/${id}/mark`, { status })
    .then((res) => res.data);
}

