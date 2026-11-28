const roundMoney = (value) =>
  Number(Number(value).toFixed(2));

export const calculatePaymentBreakdown = ({
  cash,
  upi,
  card,
  totalSales,
}) => {
  const amounts = {};

  for (const [field, value] of Object.entries({
    cash,
    upi,
    card,
  })) {
    const amount = Number(value);

    if (!Number.isFinite(amount) || amount < 0) {
      const error = new Error(
        `${field.toUpperCase()} amount must be a non-negative number.`
      );
      error.statusCode = 400;
      throw error;
    }

    amounts[field] = roundMoney(amount);
  }

  const sales = Number(totalSales);

  if (!Number.isFinite(sales) || sales < 0) {
    const error = new Error("Total sales are invalid.");
    error.statusCode = 400;
    throw error;
  }

  const totalPayment = roundMoney(
    amounts.cash + amounts.upi + amounts.card
  );
  const ledger = roundMoney(sales - totalPayment);

  if (ledger < 0) {
    const error = new Error(
      "Cash, UPI, and Card cannot exceed the total sales."
    );
    error.statusCode = 400;
    throw error;
  }

  return {
    ...amounts,
    totalPayment,
    ledger,
  };
};
