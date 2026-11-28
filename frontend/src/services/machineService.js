import api from "./api";

export const getMachines = async () => {
  const response = await api.get("/machines");
  return response?.data ?? response;
};

export const addMachine = async (payload) => {
  if (!payload || typeof payload !== "object") {
    throw new Error("Machine data is required.");
  }

  const response = await api.post("/machines", payload);
  return response?.data ?? response;
};

export const updateMachine = async (machineId, payload) => {
  if (!machineId) {
    throw new Error("Machine ID is required.");
  }
  if (!payload || typeof payload !== "object") {
    throw new Error("Machine update data is required.");
  }

  const response = await api.patch(
    `/machines/${encodeURIComponent(machineId)}`,
    payload
  );
  return response?.data ?? response;
};

export const deleteMachine = async (machineId) => {
  if (!machineId) {
    throw new Error("Machine ID is required.");
  }

  const response = await api.delete(
    `/machines/${encodeURIComponent(machineId)}`
  );
  return response?.data ?? response;
};

export default {
  getMachines,
  addMachine,
  updateMachine,
  deleteMachine,
};
