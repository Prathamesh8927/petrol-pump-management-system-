import {
  useCallback,
  useEffect,
  useState,
} from "react";
import toast from "react-hot-toast";
import { Plus, Save, X } from "lucide-react";

import {
  addNozzle,
  getNozzles,
  updateNozzle,
} from "../../services/nozzleService";

const readNozzles = (response) =>
  Array.isArray(response?.nozzles) ? response.nozzles : [];

const NozzleList = () => {
  const [nozzles, setNozzles] = useState([]);
  const [machineName, setMachineName] = useState("");
  const [nozzleFuelType, setNozzleFuelType] = useState("petrol");
  const [showMachineDialog, setShowMachineDialog] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingNozzleId, setUpdatingNozzleId] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const response = await getNozzles();
      setNozzles(readNozzles(response));
    } catch (error) {
      console.error("LOAD NOZZLE MANAGEMENT ERROR:", error);
      toast.error(
        error?.response?.data?.message ||
          error?.message ||
          "Unable to load nozzles."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const loadInitialNozzles = async () => {
      try {
        const response = await getNozzles();
        if (active) {
          setNozzles(readNozzles(response));
        }
      } catch (error) {
        if (active) {
          console.error("LOAD NOZZLE MANAGEMENT ERROR:", error);
          toast.error(
            error?.response?.data?.message ||
              error?.message ||
              "Unable to load nozzles."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadInitialNozzles();
    return () => {
      active = false;
    };
  }, []);

  const handleSaveMachineAndNozzles = async (event) => {
    event.preventDefault();
    const name = machineName.trim().replace(/\s+/g, " ");
    if (!name) {
      toast.error("Machine name is required.");
      return;
    }
    if (name.length > 100) {
      toast.error("Machine name cannot exceed 100 characters.");
      return;
    }
    if (!["petrol", "diesel"].includes(nozzleFuelType)) {
      toast.error("Select MS (Petrol) or HS (Diesel).");
      return;
    }

    try {
      setSaving(true);
      const response = await addNozzle({
        machineName: name,
        fuelType: nozzleFuelType,
      });
      const savedNozzle = response?.nozzle;
      if (savedNozzle?._id) {
        setNozzles((current) =>
          current.some(
            (nozzle) => String(nozzle._id) === String(savedNozzle._id)
          )
            ? current
            : [...current, savedNozzle]
        );
      }

      toast.success(`Nozzle added to ${name}.`);
      setMachineName("");
      setNozzleFuelType("petrol");
      setShowMachineDialog(false);
      await loadData();
    } catch (error) {
      const message =
        error?.response?.data?.message ||
        error?.message ||
        "Unable to save machine and nozzles.";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleNozzleStatus = async (nozzle) => {
    if (!nozzle?._id || updatingNozzleId) {
      return;
    }

    const currentStatus =
      String(nozzle.status || "active").toLowerCase();
    const nextStatus =
      currentStatus === "inactive" ? "active" : "inactive";

    try {
      setUpdatingNozzleId(String(nozzle._id));
      const response = await updateNozzle(nozzle._id, {
        status: nextStatus,
      });
      const updatedNozzle = response?.nozzle;

      setNozzles((current) =>
        current.map((item) =>
          String(item._id) === String(nozzle._id)
            ? { ...item, ...(updatedNozzle || {}), status: nextStatus }
            : item
        )
      );
      toast.success(
        `Nozzle ${nozzle.nozzleNumber} is now ${nextStatus}.`
      );
    } catch (error) {
      console.error("UPDATE NOZZLE STATUS ERROR:", error);
      toast.error(
        error?.response?.data?.message ||
          error?.message ||
          "Unable to update nozzle status."
      );
    } finally {
      setUpdatingNozzleId("");
    }
  };

  const sortedNozzles = [...nozzles].sort((left, right) => {
    const leftInactive =
      String(left.status || "active").toLowerCase() === "inactive";
    const rightInactive =
      String(right.status || "active").toLowerCase() === "inactive";

    return Number(leftInactive) - Number(rightInactive);
  });

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1>All Nozzles</h1>
          <p>View configured machines and their dispensing nozzles.</p>
        </div>
        <button
          type="button"
          className="primary-button"
          onClick={() => {
            setMachineName("");
            setNozzleFuelType("petrol");
            setShowMachineDialog(true);
          }}
          disabled={saving}
        >
          <Plus size={17} />
          Add Machine
        </button>
      </div>

      <div className="content-panel">
        <div className="content-panel-header">
          <div>
            <h2>Nozzles</h2>
            <p>Saved nozzles and their machine/fuel assignments.</p>
          </div>
          <span>
            {nozzles.length} nozzle{nozzles.length === 1 ? "" : "s"}
          </span>
        </div>

        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Machine</th>
                <th>Nozzle Number</th>
                <th>Fuel Type</th>
                <th>Current Reading</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="5" className="empty-table">
                    Loading nozzles...
                  </td>
                </tr>
              ) : sortedNozzles.length === 0 ? (
                <tr>
                  <td colSpan="5" className="empty-table">
                    No nozzles found.
                  </td>
                </tr>
              ) : (
                sortedNozzles.map((nozzle) => (
                  <tr key={nozzle._id}>
                    <td>{nozzle.machineName || nozzle.name || "—"}</td>
                    <td>
                      <strong>{nozzle.nozzleNumber}</strong>
                    </td>
                    <td>
                      {String(nozzle.fuelType).toLowerCase() === "diesel"
                        ? "HS (Diesel)"
                        : "MS (Petrol)"}
                    </td>
                    <td>
                      {Number(nozzle.currentReading || 0).toLocaleString(
                        "en-IN",
                        {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        }
                      )}
                    </td>
                    <td>
                      {(() => {
                        const inactive =
                          String(nozzle.status || "active").toLowerCase() ===
                          "inactive";
                        const updating =
                          updatingNozzleId === String(nozzle._id);

                        return (
                          <button
                            type="button"
                            className={`status-badge nozzle-status-toggle ${
                              inactive ? "inactive" : "active"
                            }`}
                            onClick={() =>
                              handleToggleNozzleStatus(nozzle)
                            }
                            disabled={Boolean(updatingNozzleId) || saving}
                            aria-label={`${inactive ? "Activate" : "Deactivate"} nozzle ${nozzle.nozzleNumber}`}
                            title={`${inactive ? "Activate" : "Deactivate"} this nozzle`}
                          >
                            {updating
                              ? "Updating..."
                              : inactive
                                ? "Inactive"
                                : "Active"}
                          </button>
                        );
                      })()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showMachineDialog && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setShowMachineDialog(false);
            }
          }}
        >
          <section
            className="stock-edit-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-machine-title"
          >
            <div className="stock-edit-modal-header">
              <div>
                <h2 id="add-machine-title">Add New Nozzle</h2>
                <p>
                  A matching machine name reuses its existing machine.
                </p>
              </div>
              <button
                type="button"
                className="modal-close-button"
                aria-label="Close Add Machine"
                onClick={() => setShowMachineDialog(false)}
                disabled={saving}
              >
                <X size={20} />
              </button>
            </div>
            <form
              className="clean-form"
              onSubmit={handleSaveMachineAndNozzles}
            >
              <div className="form-group">
                <label htmlFor="new-machine-name">Machine Name *</label>
                <input
                  id="new-machine-name"
                  value={machineName}
                  maxLength={100}
                  onChange={(event) => setMachineName(event.target.value)}
                  autoFocus
                  disabled={saving}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="new-nozzle-fuel-type">
                  Nozzle Fuel Type *
                </label>
                <select
                  id="new-nozzle-fuel-type"
                  value={nozzleFuelType}
                  onChange={(event) =>
                    setNozzleFuelType(event.target.value)
                  }
                  disabled={saving}
                >
                  <option value="petrol">MS (Petrol)</option>
                  <option value="diesel">HS (Diesel)</option>
                </select>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => {
                    if (!saving) {
                      setShowMachineDialog(false);
                    }
                  }}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={saving}
                >
                  <Save size={16} />
                  {saving ? "Saving..." : "Save Nozzle"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
};

export default NozzleList;
