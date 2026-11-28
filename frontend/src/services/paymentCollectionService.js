import api from "./api";

export const getPaymentMachines = async (date = "") => {
  const response = await api.get(
    "/payment-management/machines",
    {
      params: date ? { date } : {},
    }
  );

  return response?.data ?? response;
};

export const savePaymentCollection = async (
  payload,
  id = ""
) => {
  if (!payload || typeof payload !== "object") {
    throw new Error("Payment record data is required.");
  }

  const response = id
    ? await api.put(
        `/payment-management/${encodeURIComponent(id)}`,
        payload
      )
    : await api.post("/payment-management", payload);

  return response?.data ?? response;
};
