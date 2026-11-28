import {
  useCallback,
  useEffect,
  useState,
} from "react";

import {
  useSearchParams,
} from "react-router-dom";

import {
  RefreshCw,
  Fuel,
  IndianRupee,
  Banknote,
  Smartphone,
  CreditCard,
  WalletCards,
} from "lucide-react";

import toast from "react-hot-toast";

import {
  getDailySales,
} from "../../services/salesService";

const getToday = () => {
  const now =
    new Date();

  const year =
    now.getFullYear();

  const month =
    String(
      now.getMonth() + 1
    ).padStart(2, "0");

  const day =
    String(
      now.getDate()
    ).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const EMPTY_SUMMARY = {
  totalSale: 0,
  totalLitres: 0,
  petrolSale: 0,
  dieselSale: 0,
  petrolLitres: 0,
  dieselLitres: 0,
  cash: 0,
  upi: 0,
  card: 0,
  credit: 0,
  totalPayment: 0,
  ledger: 0,
};

const isValidDate = (
  value
) => {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(
      value
    )
  ) {
    return false;
  }

  const [
    year,
    month,
    day,
  ] = value
    .split("-")
    .map(Number);

  const date =
    new Date(
      year,
      month - 1,
      day
    );

  return (
    date.getFullYear() ===
      year &&
    date.getMonth() ===
      month - 1 &&
    date.getDate() ===
      day
  );
};

const DailySales = () => {
  const [searchParams] = useSearchParams();
  const requestedDate = searchParams.get("date") || "";

  const [
    date,
    setDate,
  ] = useState(
    isValidDate(requestedDate)
      ? requestedDate
      : getToday()
  );

  const [
    sales,
    setSales,
  ] = useState([]);

  const [
    summary,
    setSummary,
  ] = useState(
    EMPTY_SUMMARY
  );

  const [
    machineSummaries,
    setMachineSummaries,
  ] = useState([]);

  const [
    loading,
    setLoading,
  ] = useState(true);

  const money = (
    value
  ) =>
    Number(
      value || 0
    ).toLocaleString(
      "en-IN",
      {
        minimumFractionDigits:
          2,
        maximumFractionDigits:
          2,
      }
    );

  const number = (
    value
  ) =>
    Number(
      value || 0
    ).toLocaleString(
      "en-IN",
      {
        minimumFractionDigits:
          2,
        maximumFractionDigits:
          2,
      }
    );

  const formatDate = (
    value
  ) => {
    if (!value) {
      return "-";
    }

    const match =
      String(
        value
      ).match(
        /^(\d{4})-(\d{2})-(\d{2})$/
      );

    if (match) {
      const [
        ,
        year,
        month,
        day,
      ] = match;

      return `${day}/${month}/${year}`;
    }

    const parsed =
      new Date(value);

    if (
      Number.isNaN(
        parsed.getTime()
      )
    ) {
      return String(
        value
      );
    }

    return parsed.toLocaleDateString(
      "en-IN"
    );
  };

  const loadSales =
    useCallback(
      async () => {
        if (
          !isValidDate(
            date
          )
        ) {
          toast.error(
            "Please select a valid date."
          );

          return;
        }

        try {
          setLoading(true);

          const response =
            await getDailySales(
              date
            );

          const saleList =
            Array.isArray(
              response?.sales
            )
              ? response.sales
              : [];

          const data =
            response?.summary ||
            {};

          setSales(
            saleList
          );
          setMachineSummaries(
            Array.isArray(
              response?.machineSummaries
            )
              ? response.machineSummaries
              : []
          );

          setSummary({
            totalSale:
              Number(
                data.totalSale ??
                  0
              ),

            totalLitres:
              Number(
                data.totalLitres ??
                  0
              ),

            petrolSale:
              Number(
                data.petrolSale ??
                  0
              ),

            dieselSale:
              Number(
                data.dieselSale ??
                  0
              ),

            petrolLitres:
              Number(
                data.petrolLitres ??
                  0
              ),

            dieselLitres:
              Number(
                data.dieselLitres ??
                  0
              ),

            cash:
              Number(
                data.cash ??
                  0
              ),

            upi:
              Number(
                data.upi ??
                  0
              ),

            card:
              Number(
                data.card ??
                  0
              ),

            credit:
              Number(
                data.credit ??
                  0
              ),

            totalPayment:
              Number(
                data.totalPayment ??
                  0
              ),

            ledger:
              Number(
                data.ledger ??
                  0
              ),
          });
        } catch (error) {
          console.error(
            "LOAD DAILY SALES ERROR:",
            error
          );

          setSales([]);
          setMachineSummaries([]);

          setSummary(
            EMPTY_SUMMARY
          );

          toast.error(
            error.response?.data
              ?.message ||
              "Unable to load daily sales"
          );
        } finally {
          setLoading(false);
        }
      },
      [date]
    );

  useEffect(() => {
    loadSales();
  }, [loadSales]);

  useEffect(() => {
    const handleFocus =
      () => {
        loadSales();
      };

    window.addEventListener(
      "focus",
      handleFocus
    );

    return () => {
      window.removeEventListener(
        "focus",
        handleFocus
      );
    };
  }, [loadSales]);

  return (
    <div className="page-container">

      <div className="page-header">

        <div>
          <h1>
            Daily Sales
          </h1>

          <p>
            View petrol and diesel
            sales for the selected
            date.
          </p>
        </div>

        <div
          style={{
            display:
              "flex",
            gap:
              "10px",
            alignItems:
              "center",
            flexWrap:
              "wrap",
          }}
        >

          <input
            type="date"
            value={date}
            onChange={(event) =>
              setDate(
                event.target.value
              )
            }
            aria-label="Sales date"
          />

          <button
            type="button"
            className="secondary-button"
            onClick={
              loadSales
            }
            disabled={
              loading
            }
          >

            <RefreshCw
              size={17}
            />

            {loading
              ? "Loading..."
              : "Refresh"}

          </button>

        </div>

      </div>

      <div className="stats-grid">

        <div className="stat-card">

          <IndianRupee
            size={24}
          />

          <h4>
            Total Fuel Sales
          </h4>

          <h2>
            ₹{" "}
            {money(
              summary.totalSale
            )}
          </h2>

        </div>

        <div className="stat-card">

          <Fuel
            size={24}
          />

          <h4>
            Fuel Sold
          </h4>

          <h2>
            {number(
              summary.totalLitres
            )}{" "}
            L
          </h2>

        </div>

        <div className="stat-card">

          <Fuel
            size={24}
          />

          <h4>
            Petrol Sold
          </h4>

          <h2>
            {number(
              summary.petrolLitres
            )}{" "}
            L
          </h2>

          <p>
            ₹{" "}
            {money(
              summary.petrolSale
            )}
          </p>

        </div>

        <div className="stat-card">

          <Fuel
            size={24}
          />

          <h4>
            Diesel Sold
          </h4>

          <h2>
            {number(
              summary.dieselLitres
            )}{" "}
            L
          </h2>

          <p>
            ₹{" "}
            {money(
              summary.dieselSale
            )}
          </p>

        </div>

      </div>

      <div
        className="content-panel"
        style={{
          marginTop:
            "20px",
        }}
      >

        <div className="content-panel-header">

          <div>
            <h2>
              Payment Summary
            </h2>

            <p>
              Collection by payment
              method.
            </p>
          </div>

        </div>

        <div className="content-panel-body">

          <div className="stats-grid">

            <div className="stat-card">

              <Banknote
                size={23}
              />

              <h4>
                Cash
              </h4>

              <h2>
                ₹{" "}
                {money(
                  summary.cash
                )}
              </h2>

            </div>

            <div className="stat-card">

              <Smartphone
                size={23}
              />

              <h4>
                UPI
              </h4>

              <h2>
                ₹{" "}
                {money(
                  summary.upi
                )}
              </h2>

            </div>

            <div className="stat-card">

              <CreditCard
                size={23}
              />

              <h4>
                Card
              </h4>

              <h2>
                ₹{" "}
                {money(
                  summary.card
                )}
              </h2>

            </div>

            <div className="stat-card">

              <WalletCards
                size={23}
              />

              <h4>
                Total Payment Collected
              </h4>

              <h2>
                ₹{" "}
                {money(
                  summary.totalPayment
                )}
              </h2>

            </div>

            <div className="stat-card">

              <WalletCards
                size={23}
              />

              <h4>
                Total Ledger
              </h4>

              <h2>
                ₹{" "}
                {money(
                  summary.ledger
                )}
              </h2>

            </div>

          </div>

        </div>

      </div>

      <div
        className="content-panel"
        style={{
          marginTop:
            "20px",
        }}
      >

        <div className="content-panel-header">

          <div>
            <h2>
              Machine-wise Sales and Payments
            </h2>

            <p>
              Fuel sales come from saved nozzle readings; collection values come from Payment Management.
            </p>
          </div>

        </div>

        <div className="table-container">

          <table>

            <thead>

              <tr>
                <th>Machine</th>
                <th>Petrol Sales</th>
                <th>Diesel Sales</th>
                <th>Total Sales</th>
                <th>Cash</th>
                <th>UPI</th>
                <th>Card</th>
                <th>Total Payment</th>
                <th>Ledger</th>
              </tr>

            </thead>

            <tbody>

              {loading ? (
                <tr>
                  <td colSpan="9" className="empty-table">
                    Loading machine sales...
                  </td>
                </tr>
              ) : machineSummaries.length === 0 ? (
                <tr>
                  <td colSpan="9" className="empty-table">
                    No machines found for {formatDate(date)}.
                  </td>
                </tr>
              ) : (
                machineSummaries.map((machine) => (
                  <tr key={machine.machineId}>
                    <td><strong>{machine.machineName}</strong></td>
                    <td>₹ {money(machine.petrolSales)}</td>
                    <td>₹ {money(machine.dieselSales)}</td>
                    <td><strong>₹ {money(machine.totalSales)}</strong></td>
                    <td>₹ {money(machine.cash)}</td>
                    <td>₹ {money(machine.upi)}</td>
                    <td>₹ {money(machine.card)}</td>
                    <td><strong>₹ {money(machine.totalPayment)}</strong></td>
                    <td>₹ {money(machine.ledger)}</td>
                  </tr>
                ))
              )}

            </tbody>

          </table>

        </div>

      </div>

      <div
        className="content-panel"
        style={{
          marginTop:
            "20px",
        }}
      >

        <div className="content-panel-header">

          <div>
            <h2>
              Sales Transactions
            </h2>

            <p>
              {sales.length} transaction
              {sales.length === 1
                ? ""
                : "s"}{" "}
              found.
            </p>
          </div>

        </div>

        <div className="table-container">

          <table>

            <thead>

              <tr>

                <th>#</th>

                <th>
                  Date
                </th>

                <th>
                  Nozzle
                </th>

                <th>
                  Fuel
                </th>

                <th>
                  Quantity
                </th>

                <th>
                  Rate
                </th>

                <th>
                  Amount
                </th>

                <th>
                  Source
                </th>

              </tr>

            </thead>

            <tbody>

              {loading ? (

                <tr>

                  <td
                    colSpan="8"
                    className="empty-table"
                  >
                    Loading sales...
                  </td>

                </tr>

              ) : sales.length ===
                0 ? (

                <tr>

                  <td
                    colSpan="8"
                    className="empty-table"
                  >
                    No sales found for{" "}
                    {formatDate(
                      date
                    )}
                    .
                  </td>

                </tr>

              ) : (

                sales.map(
                  (
                    sale,
                    index
                  ) => {

                    const nozzle =
                      sale.nozzleId ||
                      {};

                    return (
                      <tr
                        key={
                          sale._id ||
                          `${date}-${index}`
                        }
                      >

                        <td>
                          {index + 1}
                        </td>

                        <td>
                          {formatDate(
                            sale.saleDate ||
                              sale.readingDate ||
                              date
                          )}
                        </td>

                        <td>
                          {nozzle.nozzleNumber ||
                            sale.nozzleNumber ||
                            "-"}
                        </td>

                        <td
                          style={{
                            textTransform:
                              "capitalize",
                          }}
                        >
                          {sale.fuelType ||
                            "-"}
                        </td>

                        <td>
                          {number(
                            sale.quantity ??
                              sale.litresSold ??
                              0
                          )}{" "}
                          L
                        </td>

                        <td>
                          ₹{" "}
                          {money(
                            sale.pricePerLitre
                          )}
                        </td>

                        <td>
                          <strong>
                            ₹{" "}
                            {money(
                              sale.totalAmount
                            )}
                          </strong>
                        </td>

                        <td
                          style={{
                            textTransform:
                              "capitalize",
                          }}
                        >
                          {sale.source ||
                            "nozzle"}
                        </td>

                      </tr>
                    );
                  }
                )

              )}

            </tbody>

          </table>

        </div>

      </div>

    </div>
  );
};

export default DailySales;