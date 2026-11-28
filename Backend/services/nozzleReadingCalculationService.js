const roundToTwo = (value) =>
  Number(Number(value).toFixed(2));

export const calculateNetNozzleSale = ({
  grossLitres,
  testLitres,
  pricePerLitre,
}) => {
  const gross = Number(grossLitres);
  const test = Number(testLitres);
  const price = Number(pricePerLitre);

  if (
    !Number.isFinite(gross) ||
    gross < 0 ||
    !Number.isFinite(test) ||
    test < 0
  ) {
    const error = new Error(
      "Test litres must be a valid non-negative number."
    );
    error.code = "INVALID_TEST_LITRES";
    throw error;
  }

  if (test > gross) {
    const error = new Error(
      "Test litres cannot exceed gross litres."
    );
    error.code = "TEST_EXCEEDS_GROSS_LITRES";
    throw error;
  }

  if (!Number.isFinite(price) || price < 0) {
    const error = new Error(
      "Fuel price must be a valid non-negative number."
    );
    error.code = "INVALID_FUEL_PRICE";
    throw error;
  }

  const roundedGross = roundToTwo(gross);
  const roundedTest = roundToTwo(test);
  const litresSold = roundToTwo(roundedGross - roundedTest);

  return {
    grossLitres: roundedGross,
    testLitres: roundedTest,
    litresSold,
    totalAmount: roundToTwo(litresSold * price),
  };
};
