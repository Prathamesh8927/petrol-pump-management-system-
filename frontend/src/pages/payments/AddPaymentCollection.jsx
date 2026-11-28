import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  useNavigate,
} from "react-router-dom";

import toast from "react-hot-toast";

import {
  getPaymentMachines,
  savePaymentCollection,
} from "../../services/paymentCollectionService";

const getToday = () => {
  const date = new Date();

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
};

const roundMoney = (value) =>
  Number(Number(value).toFixed(2));

const AddPaymentCollection = () => {
  const navigate = useNavigate();
  const [date, setDate] = useState("");
  const [machineId, setMachineId] = useState("");
  const [machines, setMachines] = useState([]);
  const [cash, setCash] = useState("");
  const [upi, setUpi] = useState("");
  const [card, setCard] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const selectedMachine = useMemo(
    () =>
      machines.find(
        (machine) => machine.machineId === machineId
      ) || null,
    [machines, machineId]
  );

  const amounts = [cash, upi, card];
  const invalidAmounts = amounts.some(
    (value) =>
      value !== "" &&
      (!/^\d*\.?\d{0,2}$/.test(value) ||
        !Number.isFinite(Number(value)) ||
        Number(value) < 0)
  );
  const totalPayment = invalidAmounts
    ? 0
    : roundMoney(
        amounts.reduce(
          (total, value) => total + Number(value || 0),
          0
        )
      );
  const totalSales = Number(
    selectedMachine?.totalSales ??
      selectedMachine?.totalSellingAmount ??
      0
  );
  const ledger = roundMoney(
    Math.max(0, totalSales - totalPayment)
  );
  const validationMessage = invalidAmounts
    ? "Enter valid non-negative amounts with up to two decimal places."
    : totalPayment > totalSales
      ? "Cash, UPI, and Card cannot exceed the total machine sales."
      : "";

  useEffect(() => {
    let active = true;

    const loadMachines = async () => {
      try {
        setLoading(true);
        const response = await getPaymentMachines(date);

        if (!active) {
          return;
        }

        if (!date) {
          setDate(response?.businessDate || getToday());
        }

        setMachines(
          Array.isArray(response?.machines)
            ? response.machines
            : []
        );
      } catch (error) {
        if (active) {
          console.error("LOAD PAYMENT MACHINES ERROR:", error);
          setMachines([]);
          toast.error(
            error?.response?.data?.message ||
              error?.message ||
              "Unable to load nozzle sales."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadMachines();
    return () => {
      active = false;
    };
  }, [date]);

  const handleDateChange = (nextDate) => {
    setDate(nextDate);
    setLoading(true);
    setMachines([]);
    setMachineId("");
    setCash("");
    setUpi("");
    setCard("");
  };

  const handleMachineChange = (nextMachineId) => {
    const machine = machines.find(
      (item) => item.machineId === nextMachineId
    );
    setMachineId(nextMachineId);
    setCash(String(machine?.cash ?? 0));
    setUpi(String(machine?.upi ?? 0));
    setCard(String(machine?.card ?? 0));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!date || !machineId || !selectedMachine) {
      toast.error("Select a business date and machine.");
      return;
    }

    if (!selectedMachine.readingIds?.length) {
      toast.error("No saved nozzle readings exist for this machine and date.");
      return;
    }

    if (validationMessage) {
      toast.error(validationMessage);
      return;
    }

    try {
      setSaving(true);
      const existingId = selectedMachine.paymentId || "";
      await savePaymentCollection(
        {
          businessDate: date,
          machineId,
          cash: Number(cash || 0),
          upi: Number(upi || 0),
          card: Number(card || 0),
        },
        existingId
      );

      toast.success(
        existingId
          ? "Payment updated successfully."
          : "Payment saved successfully."
      );
      navigate(`/sales?date=${encodeURIComponent(date)}`);
    } catch (error) {
      toast.error(
        error?.response?.data?.message ||
          error?.message ||
          "Unable to save payment."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1>Add Today's Payment</h1>
          <p>
            Record Cash, UPI, and Card against saved nozzle sales.
          </p>
        </div>
      </div>

      <div className="content-panel">
        <div className="content-panel-header">
          <h2>Payment Collection</h2>
        </div>
        <div className="content-panel-body">
          <form className="clean-form" onSubmit={handleSubmit}>
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="collection-date">Business Date *</label>
                <input
                  id="collection-date"
                  type="date"
                  value={date}
                  onChange={(event) =>
                    handleDateChange(event.target.value)
                  }
                  disabled={saving}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="collection-machine">Machine *</label>
                <select
                  id="collection-machine"
                  value={machineId}
                  onChange={(event) =>
                    handleMachineChange(event.target.value)
                  }
                  disabled={loading || saving}
                  required
                >
                  <option value="">
                    {loading ? "Loading machines..." : "Select Machine"}
                  </option>
                  {machines.map((machine) => (
                    <option
                      key={machine.machineId}
                      value={machine.machineId}
                    >
                      {machine.machineName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-row">
              {[
                [
                  "Machine MS (Petrol) Sales",
                  "collection-petrol-sales",
                  selectedMachine?.petrolSales,
                ],
                [
                  "Machine HS (Diesel) Sales",
                  "collection-diesel-sales",
                  selectedMachine?.dieselSales,
                ],
                [
                  "Total Machine Sales",
                  "collection-total-sales",
                  totalSales,
                ],
              ].map(([label, id, value]) => (
                <div className="form-group" key={id}>
                  <label htmlFor={id}>{label}</label>
                  <input
                    id={id}
                    type="number"
                    value={Number(value || 0).toFixed(2)}
                    readOnly
                  />
                </div>
              ))}

              {[
                ["Cash Amount", "cash", cash, setCash],
                ["UPI Amount", "upi", upi, setUpi],
                ["Card Amount", "card", card, setCard],
              ].map(([label, key, value, setter]) => (
                <div className="form-group" key={key}>
                  <label htmlFor={`collection-${key}`}>{label}</label>
                  <input
                    id={`collection-${key}`}
                    type="number"
                    min="0"
                    max={totalSales}
                    step="0.01"
                    value={value}
                    onChange={(event) =>
                      setter(event.target.value)
                    }
                    disabled={saving}
                    placeholder="0.00"
                  />
                </div>
              ))}

              {[
                ["Total Payment", "collection-payment-total", totalPayment],
                ["Ledger", "collection-ledger", ledger],
              ].map(([label, id, value]) => (
                <div className="form-group" key={id}>
                  <label htmlFor={id}>{label}</label>
                  <input
                    id={id}
                    type="number"
                    value={Number(value).toFixed(2)}
                    readOnly
                  />
                </div>
              ))}
            </div>

            {validationMessage && (
              <p role="alert" style={{ color: "#dc2626" }}>
                {validationMessage}
              </p>
            )}

            {!loading && machines.length === 0 && (
              <p>
                No machines are configured for this pump.
              </p>
            )}

            {selectedMachine &&
              selectedMachine.readingIds?.length === 0 && (
                <p role="status">
                  No saved nozzle readings exist for this machine and date.
                </p>
              )}

            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => navigate("/sales")}
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="primary-button"
                disabled={
                  saving ||
                  loading ||
                  !selectedMachine ||
                  !selectedMachine.readingIds?.length ||
                  Boolean(validationMessage)
                }
              >
                {saving
                  ? "Saving..."
                  : selectedMachine?.paymentId
                    ? "Update Payment"
                    : "Save Payment"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default AddPaymentCollection;
