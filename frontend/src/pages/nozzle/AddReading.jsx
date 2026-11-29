import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  useNavigate,
  useSearchParams,
} from "react-router-dom";

import toast from "react-hot-toast";

import Breadcrumbs from "../../components/Breadcrumbs";

import {
  getNozzles,
  addNozzleReading,
  getNozzleReadingHistory,
  updateNozzleReading,
} from "../../services/nozzleService";

import {
  getMachines,
} from "../../services/machineService";

import {
  getFuelPrice,
} from "../../services/fuelService";

import {
  getEmployees,
} from "../../services/expenseService";

/* =====================================================
   CONSTANTS
===================================================== */

const SHIFT_OPTIONS = [
  {
    value: "morning",
    label: "Morning Shift",
  },
  {
    value: "evening",
    label: "Evening Shift",
  },
  {
    value: "night",
    label: "Night Shift",
  },
];

const DEFAULT_TEST_LITRES = "5";

/* =====================================================
   TODAY
===================================================== */

const getToday = () => {
  const now = new Date();

  const year = now.getFullYear();

  const month = String(
    now.getMonth() + 1
  ).padStart(2, "0");

  const day = String(
    now.getDate()
  ).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

/* =====================================================
   CURRENT TIME
===================================================== */

const getCurrentTime = () => {
  const now = new Date();

  const hours = String(
    now.getHours()
  ).padStart(2, "0");

  const minutes = String(
    now.getMinutes()
  ).padStart(2, "0");

  return `${hours}:${minutes}`;
};

/* =====================================================
   DATE VALIDATION
===================================================== */

const isValidDate = (
  value
) => {
  if (
    typeof value !== "string" ||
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

  const date = new Date(
    year,
    month - 1,
    day
  );

  return (
    date.getFullYear() === year &&
    date.getMonth() ===
      month - 1 &&
    date.getDate() === day
  );
};

/* =====================================================
   TIME VALIDATION
===================================================== */

const isValidTime = (
  value
) => {
  return (
    typeof value === "string" &&
    /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(
      value
    )
  );
};

/* =====================================================
   NORMALIZE EMPLOYEES RESPONSE
===================================================== */

const normalizeEmployeesResponse = (
  response
) => {
  const data =
    response?.data ??
    response;

  if (
    Array.isArray(data)
  ) {
    return data;
  }

  if (
    Array.isArray(
      data?.employees
    )
  ) {
    return data.employees;
  }

  if (
    Array.isArray(
      data?.data?.employees
    )
  ) {
    return data.data.employees;
  }

  if (
    Array.isArray(
      data?.data
    )
  ) {
    return data.data;
  }

  if (
    Array.isArray(
      data?.results
    )
  ) {
    return data.results;
  }

  if (
    Array.isArray(
      data?.data?.results
    )
  ) {
    return data.data.results;
  }

  return [];
};

/* =====================================================
   NORMALIZE NOZZLES
===================================================== */

const normalizeNozzles = (
  data
) => {
  const list =
    Array.isArray(data)
      ? data
      : Array.isArray(
          data?.nozzles
        )
        ? data.nozzles
        : Array.isArray(
            data?.data
          )
          ? data.data
          : Array.isArray(
              data?.data?.nozzles
            )
            ? data.data.nozzles
            : [];

  if (
    !Array.isArray(list)
  ) {
    return [];
  }

  return list.filter(
    (item) =>
      item &&
      typeof item ===
        "object" &&
      item._id
  );
};

const getMachineIdentity = (nozzle) => {
  const configuredMachineId =
    nozzle?.machineId &&
    typeof nozzle.machineId === "object"
      ? nozzle.machineId._id
      : nozzle?.machineId;

  if (configuredMachineId) {
    const machineName =
      nozzle?.machineName ||
      nozzle?.machineId?.name ||
      nozzle?.name ||
      "";

    return {
      machineId: String(configuredMachineId),
      machineName,
    };
  }

  const machineName = String(nozzle?.name || "").trim();

  if (machineName) {
    return {
      machineId: `name:${machineName.toLowerCase()}`,
      machineName,
    };
  }

  return {
    machineId: `nozzle:${nozzle?._id}`,
    machineName: `Nozzle ${nozzle?.nozzleNumber || ""}`,
  };
};

/* =====================================================
   NORMALIZE READING HISTORY
===================================================== */

const normalizeReadingHistory = (
  response
) => {
  const data =
    response?.data ??
    response;

  if (
    Array.isArray(data)
  ) {
    return data;
  }

  if (
    Array.isArray(
      data?.readings
    )
  ) {
    return data.readings;
  }

  if (
    Array.isArray(
      data?.history
    )
  ) {
    return data.history;
  }

  if (
    Array.isArray(
      data?.data
    )
  ) {
    return data.data;
  }

  if (
    Array.isArray(
      data?.data?.readings
    )
  ) {
    return data.data.readings;
  }

  if (
    Array.isArray(
      data?.data?.history
    )
  ) {
    return data.data.history;
  }

  if (
    Array.isArray(
      data?.results
    )
  ) {
    return data.results;
  }

  return [];
};

/* =====================================================
   GET EMPLOYEE ID
===================================================== */

const getEmployeeId = (
  employee
) => {
  return (
    employee?._id ||
    employee?.id ||
    null
  );
};

/* =====================================================
   GET EMPLOYEE DISPLAY NAME
===================================================== */

const getEmployeeDisplayName = (
  employee
) => {
  return (
    employee?.name?.trim() ||
    "Unnamed Employee"
  );
};

/* =====================================================
   GET READING ID
===================================================== */

const getReadingId = (
  reading
) => {
  return (
    reading?._id ||
    reading?.id ||
    reading?.readingId ||
    null
  );
};

/* =====================================================
   GET READING NOZZLE ID
===================================================== */

const getReadingNozzleId = (
  reading
) => {
  return (
    reading?.nozzleId?._id ||
    reading?.nozzleId ||
    reading?.nozzle?._id ||
    reading?.nozzle?.id ||
    null
  );
};

/* =====================================================
   GET READING STAFF ID
===================================================== */

const getReadingStaffId = (
  reading
) => {
  return (
    reading?.employeeId?._id ||
    reading?.employeeId ||
    null
  );
};

/* =====================================================
   GET READING DATE
===================================================== */

const getReadingDate = (
  reading
) => {
  const value =
    reading?.readingDate ||
    reading?.date ||
    reading?.saleDate ||
    "";

  if (!value) {
    return "";
  }

  return String(
    value
  ).slice(0, 10);
};

/* =====================================================
   GET READING TIME
===================================================== */

const getReadingTime = (
  reading
) => {
  const directTime =
    String(
      reading?.readingTime ||
        ""
    ).trim();

  if (
    isValidTime(
      directTime
    )
  ) {
    return directTime;
  }

  const createdAt =
    reading?.createdAt;

  if (!createdAt) {
    return "";
  }

  const date =
    new Date(
      createdAt
    );

  if (
    Number.isNaN(
      date.getTime()
    )
  ) {
    return "";
  }

  const formatter =
    new Intl.DateTimeFormat(
      "en-GB",
      {
        timeZone:
          "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }
    );

  return formatter.format(
    date
  );
};

/* =====================================================
   ADD READING
===================================================== */

const AddReading = () => {
  const navigate =
    useNavigate();

  const [
    searchParams,
  ] = useSearchParams();

  /* ===================================================
     EDIT MODE
  =================================================== */

  const editReadingId =
    searchParams.get(
      "edit"
    );

  const isEditMode =
    Boolean(
      editReadingId
    );

  /* ===================================================
     NOZZLES
  =================================================== */

  const [
    nozzles,
    setNozzles,
  ] = useState([]);

  const [
    machines,
    setMachines,
  ] = useState([]);

  const [
    nozzleId,
    setNozzleId,
  ] = useState("");

  const [
    machineId,
    setMachineId,
  ] = useState("");

  const [
    nozzleLoading,
    setNozzleLoading,
  ] = useState(true);

  /* ===================================================
     SHIFT
  =================================================== */

  const [
    shiftName,
    setShiftName,
  ] = useState("");

  /* ===================================================
     STAFF
  =================================================== */

  const [
    staff,
    setStaff,
  ] = useState([]);

  const [
    staffId,
    setStaffId,
  ] = useState("");

  const [
    staffLoading,
    setStaffLoading,
  ] = useState(true);

  /* ===================================================
     FORM
  =================================================== */

  const [
    closingReading,
    setClosingReading,
  ] = useState("");

  const [
    openingReading,
    setOpeningReading,
  ] = useState("");

  const [
    testLitres,
    setTestLitres,
  ] = useState(DEFAULT_TEST_LITRES);

  const [
    note,
    setNote,
  ] = useState("");

  const [
    date,
    setDate,
  ] = useState(
    getToday()
  );

  const [
    readingTime,
    setReadingTime,
  ] = useState(
    getCurrentTime()
  );

  /* ===================================================
     EDIT READING
  =================================================== */

  const [
    existingReading,
    setExistingReading,
  ] = useState(null);

  const [
    editLoading,
    setEditLoading,
  ] = useState(
    isEditMode
  );

  /* ===================================================
     LOADING
  =================================================== */

  const [
    loading,
    setLoading,
  ] = useState(false);

  const [
    fuelPrices,
    setFuelPrices,
  ] = useState(null);

  /* ===================================================
     LOAD FUEL PRICES
  =================================================== */

  useEffect(() => {
    let mounted = true;

    const loadFuelPrices =
      async () => {
        try {
          const response =
            await getFuelPrice();

          if (mounted) {
            setFuelPrices(
              response?.fuelPrice ||
                response?.data
                  ?.fuelPrice ||
                null
            );
          }
        } catch (error) {
          if (mounted) {
            console.error(
              "LOAD FUEL PRICES ERROR:",
              error
            );
          }
        }
      };

    loadFuelPrices();

    return () => {
      mounted = false;
    };
  }, []);

  /* ===================================================
     LOAD NOZZLES
  =================================================== */

  useEffect(() => {
    let mounted = true;

    const loadNozzles =
      async () => {
        try {
          setNozzleLoading(
            true
          );

          const [data, machineResponse] =
            await Promise.all([
              getNozzles(),
              getMachines(),
            ]);

          if (!mounted) {
            return;
          }

          const machineList =
            Array.isArray(machineResponse?.machines)
              ? machineResponse.machines
              : [];

          setMachines(machineList);

          const list =
            normalizeNozzles(
              data
            );

          const activeNozzles =
            list.filter(
              (item) => {
                const active =
                  item?.active;

                const status =
                  String(
                    item?.status ||
                      ""
                  ).toLowerCase();

                if (
                  active === false ||
                  active ===
                    "false"
                ) {
                  return false;
                }

                if (
                  status ===
                  "inactive"
                ) {
                  return false;
                }

                return true;
              }
            );

          setNozzles(
            activeNozzles
          );
        } catch (error) {
          if (!mounted) {
            return;
          }

          console.error(
            "LOAD NOZZLES ERROR:",
            error
          );

          toast.error(
            error?.response
              ?.data?.message ||
              error?.message ||
              "Unable to load nozzles."
          );

          setNozzles([]);
          setMachines([]);
        } finally {
          if (mounted) {
            setNozzleLoading(
              false
            );
          }
        }
      };

    loadNozzles();

    return () => {
      mounted = false;
    };
  }, []);

  /* ===================================================
     LOAD STAFF
  =================================================== */

  useEffect(() => {
    let mounted = true;

    const loadStaff =
      async () => {
        try {
          setStaffLoading(
            true
          );

          const response =
            await getEmployees();

          if (!mounted) {
            return;
          }

          const employees =
            normalizeEmployeesResponse(
              response
            );

          let activeStaff =
            employees.filter(
              (employee) =>
                employee &&
                String(
                  employee.status || ""
                ).toLowerCase() ===
                  "active" &&
                String(
                  employee.name || ""
                ).trim() &&
                getEmployeeId(employee)
            );

          const uniqueStaff =
            new Map();

          activeStaff.forEach(
            (employee) => {
              const id =
                getEmployeeId(employee);

              if (id) {
                uniqueStaff.set(
                  String(id),
                  employee
                );
              }
            }
          );

          activeStaff =
            Array.from(
              uniqueStaff.values()
            );

          setStaff(
            activeStaff
          );

          if (activeStaff.length === 1) {
            const onlyStaff =
              activeStaff[0];

            const onlyStaffId =
              getEmployeeId(onlyStaff);

            if (
              onlyStaffId
            ) {
              setStaffId(
                String(
                  onlyStaffId
                )
              );
            }
          }
        } catch (error) {
          if (!mounted) {
            return;
          }

          console.error(
            "LOAD STAFF ERROR:",
            error
          );

          const status =
            error?.response
              ?.status;

          if (
            status === 401
          ) {
            toast.error(
              "Authentication required. Please log in again."
            );
          } else if (
            status === 403
          ) {
            toast.error(
              error?.response
                ?.data
                ?.message ||
                "You are not authorized to view pump staff."
            );
          } else {
            toast.error(
              error?.response
                ?.data
                ?.message ||
                error?.message ||
                "Unable to load pump staff."
            );
          }

          setStaff([]);
        } finally {
          if (mounted) {
            setStaffLoading(
              false
            );
          }
        }
      };

    loadStaff();

    return () => {
      mounted = false;
    };
  }, []);

  /* ===================================================
     LOAD EXISTING READING FOR EDIT
  =================================================== */

  useEffect(() => {
    if (!isEditMode) {
      return undefined;
    }

    let mounted = true;

    const loadExistingReading =
      async () => {
        try {
          setEditLoading(
            true
          );

          const response =
            await getNozzleReadingHistory();

          if (!mounted) {
            return;
          }

          const readings =
            normalizeReadingHistory(
              response
            );

          const foundReading =
            readings.find(
              (item) =>
                String(
                  getReadingId(
                    item
                  )
                ) ===
                String(
                  editReadingId
                )
            );

          if (!foundReading) {
            toast.error(
              "The nozzle reading could not be found."
            );

            navigate(
              "/nozzle/readings",
              {
                replace: true,
              }
            );

            return;
          }

          setExistingReading(
            foundReading
          );

          const existingNozzleId =
            getReadingNozzleId(
              foundReading
            );

          const existingStaffId =
            getReadingStaffId(
              foundReading
            );

          const existingShift =
            String(
              foundReading?.shiftName ||
                foundReading?.shift ||
                ""
            )
              .trim()
              .toLowerCase();

          const existingClosing =
            foundReading?.closingReading ??
            foundReading?.closing ??
            "";

          const existingTestLitres =
            foundReading?.testLitres ?? 0;

          const existingNote =
            foundReading?.note ||
            "";

          const existingDate =
            getReadingDate(
              foundReading
            );

          const existingTime =
            getReadingTime(
              foundReading
            );

          if (
            existingNozzleId
          ) {
            setNozzleId(
              String(
                existingNozzleId
              )
            );
          }

          if (
            existingStaffId
          ) {
            setStaffId(
              String(
                existingStaffId
              )
            );
          }

          if (
            SHIFT_OPTIONS.some(
              (item) =>
                item.value ===
                existingShift
            )
          ) {
            setShiftName(
              existingShift
            );
          }

          setClosingReading(
            existingClosing !==
              null &&
            existingClosing !==
              undefined
              ? String(
                  existingClosing
                )
              : ""
          );

          setTestLitres(
            String(existingTestLitres)
          );

          setNote(
            String(
              existingNote ||
                ""
            )
          );

          if (
            isValidDate(
              existingDate
            )
          ) {
            setDate(
              existingDate
            );
          }

          if (
            isValidTime(
              existingTime
            )
          ) {
            setReadingTime(
              existingTime
            );
          } else {
            setReadingTime(
              getCurrentTime()
            );
          }
        } catch (error) {
          if (!mounted) {
            return;
          }

          console.error(
            "LOAD EXISTING READING ERROR:",
            error
          );

          toast.error(
            error?.response
              ?.data?.message ||
              error?.message ||
              "Unable to load the reading."
          );

          navigate(
            "/nozzle/readings",
            {
              replace: true,
            }
          );
        } finally {
          if (mounted) {
            setEditLoading(
              false
            );
          }
        }
      };

    loadExistingReading();

    return () => {
      mounted = false;
    };
  }, [
    isEditMode,
    editReadingId,
    navigate,
  ]);

  /* ===================================================
     SELECTED NOZZLE
  =================================================== */

  const selectedNozzle =
    useMemo(
      () =>
        nozzles.find(
          (item) =>
            String(
              item?._id
            ) ===
            String(
              nozzleId
            )
        ) || null,
      [
        nozzles,
        nozzleId,
      ]
    );

  const fuelType = String(
    selectedNozzle?.fuelType || ""
  ).toLowerCase();
  const isFirstReading =
    !isEditMode &&
    Boolean(selectedNozzle) &&
    selectedNozzle.hasReadings === false;
  const activeMachineId =
    machineId ||
    (selectedNozzle
      ? getMachineIdentity(selectedNozzle).machineId
      : "");

  const machineOptions = useMemo(() => {
    return machines.map((machine) => ({
      machineId: String(machine._id),
      machineName: machine.name,
      machineNumber: machine.machineNumber || "",
    })).sort(
      (left, right) =>
        left.machineName.localeCompare(right.machineName)
    );
  }, [machines]);

  const machineNozzles = useMemo(
    () =>
      nozzles.filter(
        (nozzle) =>
          String(nozzle.machineId || "") === activeMachineId
      ),
    [nozzles, activeMachineId]
  );

  /* ===================================================
     SELECTED STAFF
  =================================================== */

  const selectedStaff =
    useMemo(
      () =>
        staff.find(
          (employee) =>
            String(
              getEmployeeId(employee)
            ) ===
            String(
              staffId
            )
        ) || null,
      [
        staff,
        staffId,
      ]
    );

  /* ===================================================
     OPENING READING
  =================================================== */

  const opening =
    isEditMode &&
    existingReading
      ? Number(
          existingReading?.openingReading ??
            existingReading?.opening ??
            0
        )
      : Number(
          isFirstReading && openingReading !== ""
            ? openingReading
            : selectedNozzle?.currentReading ?? 0
        );

  /* ===================================================
     CLOSING READING
  =================================================== */

  const closing =
    Number(
      closingReading
    );

  const validClosing =
    closingReading !== "" &&
    Number.isFinite(
      closing
    );

  /* ===================================================
     LITRES SOLD
  =================================================== */

  const grossLitres =
    selectedNozzle &&
    validClosing &&
    closing > opening
      ? Number((closing - opening).toFixed(2))
      : 0;

  const testLitresValue =
    Number(testLitres);
  const validTestLitres =
    testLitres !== "" &&
    Number.isFinite(testLitresValue) &&
    testLitresValue >= 0;
  const testExceedsGross =
    grossLitres > 0 &&
    validTestLitres &&
    testLitresValue > grossLitres;

  const litresSold =
    grossLitres > 0 &&
    validTestLitres &&
    !testExceedsGross
      ? Number((grossLitres - testLitresValue).toFixed(2))
      : 0;

  /* ===================================================
     PRICE
  =================================================== */

  const historicalPrice =
    Number(
      existingReading?.pricePerLitre
    );

  const currentPrice =
    Number(
      String(
        selectedNozzle?.fuelType ||
          ""
      ).toLowerCase() ===
        "diesel"
        ? fuelPrices?.dieselPrice
        : fuelPrices?.petrolPrice
    );

  const pricePerLitre =
    isEditMode &&
    Number.isFinite(
      historicalPrice
    )
      ? historicalPrice
      : currentPrice;

  const previewAmount =
    Number.isFinite(
      pricePerLitre
    )
      ? Number(
          (
            litresSold *
            pricePerLitre
          ).toFixed(2)
        )
      : 0;

  /* ===================================================
     NOZZLE CHANGE
  =================================================== */

  const handleNozzleChange =
    (event) => {
      if (isEditMode) {
        return;
      }

      setNozzleId(
        event.target.value
      );

      const selected =
        nozzles.find(
          (item) =>
            String(item?._id) ===
            String(event.target.value)
        );

      if (selected) {
        setMachineId(
          getMachineIdentity(selected).machineId
        );
      }

      setClosingReading(
        ""
      );

      setOpeningReading("");
    };

  const handleMachineChange = (event) => {
    if (isEditMode) {
      return;
    }

    setMachineId(event.target.value);
    setNozzleId("");
    setClosingReading("");
    setOpeningReading("");
  };

  /* ===================================================
     SHIFT CHANGE
  =================================================== */

  const handleShiftChange =
    (event) => {
      if (isEditMode) {
        return;
      }

      setShiftName(
        event.target.value
      );
    };

  /* ===================================================
     STAFF CHANGE
  =================================================== */

  const handleStaffChange =
    (event) => {
      setStaffId(
        event.target.value
      );
    };

  /* ===================================================
     SUBMIT
  =================================================== */

  const handleSubmit =
    async (event) => {
      event.preventDefault();

      if (loading) {
        return;
      }

      if (editLoading) {
        toast.error(
          "Please wait while the reading is loading."
        );

        return;
      }

      if (!nozzleId) {
        toast.error(
          "Please select a nozzle."
        );

        return;
      }

      if (!activeMachineId) {
        toast.error(
          "Please select a machine."
        );

        return;
      }

      if (!selectedNozzle) {
        toast.error(
          "Selected nozzle was not found."
        );

        return;
      }

      if (
        getMachineIdentity(selectedNozzle).machineId !==
        activeMachineId
      ) {
        toast.error(
          "Selected nozzle does not belong to the selected machine."
        );

        return;
      }

      if (
        !["petrol", "diesel"].includes(
          fuelType
        ) ||
        fuelType !==
          String(
            selectedNozzle.fuelType || ""
          ).toLowerCase()
      ) {
        toast.error(
          "Fuel type must match the selected nozzle."
        );

        return;
      }

      if (!shiftName) {
        toast.error(
          "Please select a shift."
        );

        return;
      }

      const validShift =
        SHIFT_OPTIONS.some(
          (shift) =>
            shift.value ===
            shiftName
        );

      if (!validShift) {
        toast.error(
          "Please select a valid shift."
        );

        return;
      }

      if (!staffId) {
        toast.error(
          "Please select an employee."
        );

        return;
      }

      if (!selectedStaff) {
        toast.error(
          "Selected employee was not found. Please choose an active employee."
        );

        return;
      }

      if (
        String(
          selectedStaff.status || ""
        ).toLowerCase() !== "active"
      ) {
        toast.error(
          "Selected employee is inactive. Please choose an active employee."
        );

        return;
      }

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

      if (
        !isValidTime(
          readingTime
        )
      ) {
        toast.error(
          "Please enter a valid reading time."
        );

        return;
      }

      if (
        isFirstReading &&
        (
          openingReading === "" ||
          !Number.isFinite(Number(openingReading)) ||
          Number(openingReading) < 0
        )
      ) {
        toast.error(
          "Enter a valid opening reading."
        );

        return;
      }

      if (
        !Number.isFinite(
          opening
        ) ||
        opening < 0
      ) {
        toast.error(
          "Invalid opening reading."
        );

        return;
      }

      if (
        !validClosing ||
        closing < 0
      ) {
        toast.error(
          "Enter a valid closing reading."
        );

        return;
      }

      if (
        closing <= opening
      ) {
        toast.error(
          `Closing reading must be greater than ${opening.toFixed(
            2
          )}.`
        );

        return;
      }

      if (!validTestLitres) {
        toast.error(
          "Test litres must be a valid non-negative number."
        );
        return;
      }

      if (testLitresValue > grossLitres) {
        toast.error(
          "Test litres cannot exceed the gross litres dispensed."
        );
        return;
      }

      const trimmedNote =
        String(
          note || ""
        ).trim();

      if (
        trimmedNote.length >
        500
      ) {
        toast.error(
          "Note cannot exceed 500 characters."
        );

        return;
      }

      try {
        setLoading(
          true
        );

        /* =================================================
           EDIT EXISTING READING
        ================================================= */

        if (isEditMode) {
          const requestBody = {
            machineId: activeMachineId,
            closingReading:
              closing,

            testLitres:
              Number(testLitresValue.toFixed(2)),

            fuelType,

            employeeId: staffId,

            readingTime,

            note:
              trimmedNote,
          };

          const response =
            await updateNozzleReading(
              editReadingId,
              requestBody
            );

          const updatedAmount =
            Number(
              response?.totalAmount ??
                response?.reading
                  ?.totalAmount ??
                response?.sale
                  ?.totalAmount ??
                response?.data
                  ?.totalAmount ??
                response?.data
                  ?.sale
                  ?.totalAmount ??
                previewAmount ??
                0
            );

          toast.success(
            `₹${updatedAmount.toFixed(
              2
            )} reading updated successfully`
          );

          navigate(
            "/nozzle/readings"
          );

          return;
        }

        /* =================================================
           NEW NORMAL READING
        ================================================= */

        const response =
          await addNozzleReading({
            machineId: activeMachineId,
            nozzleId,

            fuelType,

            shiftName,

            employeeId: staffId,

            ...(isFirstReading
              ? { openingReading: opening }
              : {}),

            closingReading:
              closing,

            testLitres:
              Number(testLitresValue.toFixed(2)),

            readingDate:
              date,

            readingTime,

            note:
              trimmedNote,
          });

        const totalAmount =
          Number(
            response?.totalAmount ??
              response?.sale
                ?.totalAmount ??
              response?.data
                ?.totalAmount ??
              response?.data
                ?.sale
                ?.totalAmount ??
              previewAmount ??
              0
          );

        toast.success(
          `₹${totalAmount.toFixed(
            2
          )} sale recorded successfully`
        );

        navigate(
          "/nozzle/readings"
        );
      } catch (error) {
        console.error(
          "SAVE / UPDATE READING ERROR:",
          error
        );

        const backendMessage =
          error?.response
            ?.data?.message ||
          error?.response
            ?.data?.error ||
          error?.message ||
          (isEditMode
            ? "Unable to update reading."
            : "Unable to save reading.");

        toast.error(
          backendMessage
        );
      } finally {
        setLoading(
          false
        );

      }
    };

  /* =====================================================
     RENDER
  ===================================================== */

  return (
    <div className="page-container">

      <Breadcrumbs
        items={[
          {
            label:
              "Nozzles",
            path:
              "/nozzle",
          },
          {
            label:
              isEditMode
                ? "Edit Reading"
                : "Add Reading",
          },
        ]}
      />

      <div className="page-header">

        <div>

          <h1>
            {isEditMode
              ? "Edit Reading"
              : "Add Reading"}
          </h1>

          <p>
            {isEditMode
              ? "Update the saved shift reading and its sale details."
              : "Enter the shift closing meter reading to record fuel sales."}
          </p>

        </div>

      </div>

      {/* =================================================
          EDIT MODE INFORMATION
      ================================================= */}

      {isEditMode &&
        existingReading && (
          <div
            className="content-panel"
            style={{
              marginBottom:
                "16px",
              border:
                "1px solid #bfdbfe",
              background:
                "#eff6ff",
            }}
          >
            <div
              className="content-panel-body"
              style={{
                padding:
                  "14px 16px",
              }}
            >
              <strong
                style={{
                  color:
                    "#1d4ed8",
                }}
              >
                Editing existing nozzle
                reading
              </strong>

              <p
                style={{
                  margin:
                    "6px 0 0",
                  fontSize:
                    "13px",
                  opacity:
                    0.75,
                }}
              >
                Nozzle, shift, date and
                opening reading are locked.
                Closing reading, staff,
                reading time and note can be
                updated.
              </p>
            </div>
          </div>
        )}

      {/* =================================================
          PAYMENT
      ================================================= */}

      {/* =================================================
          MAIN FORM
      ================================================= */}

      <div
        className="content-panel"
      >

        <div className="content-panel-header">

          <h2>
            {isEditMode
              ? "Update Meter Reading"
              : "Meter Reading"}
          </h2>

        </div>

        <div className="content-panel-body">

          {editLoading ? (
            <div
              style={{
                padding:
                  "30px 10px",
                textAlign:
                  "center",
                opacity:
                  0.7,
              }}
            >
              Loading existing
              reading...
            </div>
          ) : (
            <form
              className="clean-form"
              onSubmit={
                handleSubmit
              }
              noValidate
            >

              {/* =================================================
                  MACHINE
              ================================================= */}

              <div className="form-group">
                <label htmlFor="reading-machine">
                  Machine *
                </label>

                <select
                  id="reading-machine"
                  value={activeMachineId}
                  onChange={handleMachineChange}
                  disabled={
                    nozzleLoading ||
                    loading ||
                    machineOptions.length === 0 ||
                    isEditMode
                  }
                  required
                >
                  <option value="">
                    {nozzleLoading
                      ? "Loading machines..."
                      : "Select Machine"}
                  </option>
                  {machineOptions.map((machine) => (
                    <option
                      key={machine.machineId}
                      value={machine.machineId}
                    >
                      {machine.machineName}
                      {machine.machineNumber
                        ? ` (${machine.machineNumber})`
                        : ""}
                    </option>
                  ))}
                </select>

                {isEditMode && (
                  <small>
                    Machine cannot be changed while editing a saved reading.
                  </small>
                )}
              </div>

              {/* =================================================
                  NOZZLE
              ================================================= */}

              <div className="form-group">

                <label
                  htmlFor="reading-nozzle"
                  style={{
                    color:
                      "#2563eb",
                    fontWeight:
                      "600",
                  }}
                >
                  Nozzle *
                </label>

                <select
                  id="reading-nozzle"
                  value={
                    nozzleId
                  }
                  onChange={
                    handleNozzleChange
                  }
                  disabled={
                    nozzleLoading ||
                    loading ||
                    !activeMachineId ||
                    machineNozzles.length === 0 ||
                    isEditMode
                  }
                  required
                  style={{
                    borderColor:
                      nozzleId
                        ? "#93c5fd"
                        : undefined,
                    backgroundColor:
                      nozzleId
                        ? "#eff6ff"
                        : undefined,
                  }}
                >

                  <option
                    value=""
                    disabled
                  >
                    {nozzleLoading
                      ? "Loading nozzles..."
                      : "Select Nozzle"}
                  </option>

                  {machineNozzles.map(
                    (
                      nozzle
                    ) => (
                      <option
                        key={
                          nozzle._id
                        }
                        value={
                          nozzle._id
                        }
                      >
                        Nozzle{" "}
                        {
                          nozzle.nozzleNumber
                        }{" "}
                        -{" "}
                        {String(
                          nozzle.fuelType ||
                            ""
                        ).toLowerCase() ===
                        "diesel"
                          ? "Diesel"
                          : "Petrol"}
                      </option>
                    )
                  )}

                </select>

                {isEditMode && (
                  <small
                    style={{
                      display:
                        "block",
                      marginTop:
                        "6px",
                      opacity:
                        0.65,
                    }}
                  >
                    Nozzle cannot be
                    changed while editing
                    a saved reading.
                  </small>
                )}

                {!nozzleLoading &&
                  activeMachineId &&
                  machineNozzles.length === 0 && (
                    <small
                      style={{
                        display:
                          "block",
                        marginTop:
                          "6px",
                        opacity:
                          0.7,
                      }}
                    >
                      No active nozzles are configured for this machine.
                    </small>
                  )}

              </div>

              {/* =================================================
                  SHIFT / STAFF
              ================================================= */}

              <div className="form-row">

                {/* SHIFT */}

                <div className="form-group">

                  <label
                    htmlFor="reading-shift"
                  >
                    Shift *
                  </label>

                  <select
                    id="reading-shift"
                    value={
                      shiftName
                    }
                    onChange={
                      handleShiftChange
                    }
                    disabled={
                      loading ||
                      isEditMode
                    }
                    required
                  >

                    <option
                      value=""
                      disabled
                    >
                      Select Shift
                    </option>

                    {SHIFT_OPTIONS.map(
                      (
                        shift
                      ) => (
                        <option
                          key={
                            shift.value
                          }
                          value={
                            shift.value
                          }
                        >
                          {
                            shift.label
                          }
                        </option>
                      )
                    )}

                  </select>

                  {isEditMode && (
                    <small
                      style={{
                        display:
                          "block",
                        marginTop:
                          "6px",
                        opacity:
                          0.65,
                      }}
                    >
                      Shift is locked for
                      this saved reading.
                    </small>
                  )}

                </div>

                {/* STAFF */}

                <div className="form-group">

                  <label
                    htmlFor="reading-staff"
                  >
                    Employee *
                  </label>

                  <select
                    id="reading-staff"
                    value={
                      staffId
                    }
                    onChange={
                      handleStaffChange
                    }
                    disabled={
                      staffLoading ||
                      loading ||
                      staff.length ===
                        0
                    }
                    required
                  >

                    <option
                      value=""
                      disabled
                    >
                      {staffLoading
                        ? "Loading staff..."
                        : staff.length ===
                            0
                          ? "No employees found. Please add employees first."
                          : "Select Employee"}
                    </option>

                    {staff.map(
                      (
                        employee
                      ) => {

                        const displayName =
                          getEmployeeDisplayName(
                            employee
                          );

                        const employeeId =
                          getEmployeeId(
                            employee
                          );

                        return (
                          <option
                            key={
                              employeeId
                            }
                            value={
                              employeeId
                            }
                          >
                            {
                              displayName
                            }
                          </option>
                        );
                      }
                    )}

                  </select>

                  {!staffLoading &&
                    staff.length ===
                      0 && (
                      <small
                        style={{
                          display:
                            "block",
                          marginTop:
                            "6px",
                          color:
                            "#dc2626",
                          opacity:
                            0.85,
                        }}
                      >
                        No employees found. Please add employees first.
                      </small>
                    )}

                  {!staffLoading &&
                    staff.length >
                      0 && (
                      <small
                        style={{
                          display:
                            "block",
                          marginTop:
                            "6px",
                          opacity:
                            0.65,
                        }}
                      >
                        {
                          staff.length
                        }{" "}
                        active employee
                        {staff.length !==
                        1
                          ? "s"
                          : ""}{" "}
                        available.
                      </small>
                    )}

                </div>

              </div>

              {/* =================================================
                  SELECTED STAFF
              ================================================= */}

              {selectedStaff && (
                <div
                  style={{
                    marginTop:
                      "-4px",
                    marginBottom:
                      "16px",
                    padding:
                      "10px 12px",
                    borderRadius:
                      "8px",
                    background:
                      "#f8fafc",
                    border:
                      "1px solid #e2e8f0",
                    fontSize:
                      "13px",
                  }}
                >

                  <strong>
                    Shift Employee:
                  </strong>{" "}

                  {
                    getEmployeeDisplayName(
                      selectedStaff
                    )
                  }

                  {selectedStaff.designation
                    ? ` • ${selectedStaff.designation}`
                    : ""}

                </div>
              )}

              {/* =================================================
                  SELECTED STATS
              ================================================= */}

              {selectedNozzle && (
                <div className="stats-grid">

                  {/* NOZZLE */}

                  <div
                    className="stat-card"
                    style={{
                      border:
                        "1px solid #bfdbfe",
                      background:
                        "#eff6ff",
                    }}
                  >

                    <h4
                      style={{
                        color:
                          "#2563eb",
                      }}
                    >
                      Nozzle
                    </h4>

                    <h2
                      style={{
                        color:
                          "#1d4ed8",
                      }}
                    >
                      {
                        selectedNozzle.nozzleNumber
                      }
                    </h2>

                  </div>

                  {/* FUEL */}

                  <div
                    className="stat-card"
                    style={{
                      border:
                        String(
                          selectedNozzle.fuelType ||
                            ""
                        ).toLowerCase() ===
                        "diesel"
                          ? "1px solid #c4b5fd"
                          : "1px solid #bbf7d0",
                      background:
                        String(
                          selectedNozzle.fuelType ||
                            ""
                        ).toLowerCase() ===
                        "diesel"
                          ? "#f5f3ff"
                          : "#f0fdf4",
                    }}
                  >

                    <h4
                      style={{
                        color:
                          String(
                            selectedNozzle.fuelType ||
                              ""
                          ).toLowerCase() ===
                          "diesel"
                            ? "#7c3aed"
                            : "#16a34a",
                      }}
                    >
                      Fuel
                    </h4>

                    <h2
                      style={{
                        color:
                          String(
                            selectedNozzle.fuelType ||
                              ""
                          ).toLowerCase() ===
                          "diesel"
                            ? "#6d28d9"
                            : "#15803d",
                        textTransform:
                          "capitalize",
                      }}
                    >
                      {
                        selectedNozzle.fuelType
                      }
                    </h2>

                  </div>

                  {/* OPENING */}

                  <div
                    className="stat-card"
                    style={{
                      border:
                        "1px solid #fed7aa",
                      background:
                        "#fff7ed",
                    }}
                  >

                    <h4
                      style={{
                        color:
                          "#ea580c",
                      }}
                    >
                      Opening Reading
                    </h4>

                    <h2
                      style={{
                        color:
                          "#c2410c",
                      }}
                    >
                      {opening.toFixed(
                        2
                      )}
                    </h2>

                  </div>

                  {/* SOLD */}

                  <div
                    className="stat-card"
                    style={{
                      border:
                        "1px solid #fecdd3",
                      background:
                        "#fff1f2",
                    }}
                  >

                    <h4
                      style={{
                        color:
                          "#e11d48",
                      }}
                    >
                      Net Selling Litres
                    </h4>

                    <h2
                      style={{
                        color:
                          "#be123c",
                      }}
                    >
                      {litresSold.toFixed(
                        2
                      )}{" "}
                      L
                    </h2>

                  </div>

                </div>
              )}

              {/* =================================================
                  CLOSING / DATE / TIME
              ================================================= */}

              {isFirstReading && (
                <div className="form-group">
                  <label htmlFor="opening-reading">
                    Opening Reading *
                  </label>

                  <input
                    id="opening-reading"
                    type="number"
                    step="0.01"
                    min="0"
                    value={openingReading}
                    onChange={(event) =>
                      setOpeningReading(event.target.value)
                    }
                    disabled={loading}
                    placeholder="Enter opening meter reading"
                    required
                  />
                </div>
              )}

              <div className="form-row">

                <div className="form-group">

                  <label
                    htmlFor="closing-reading"
                    style={{
                      color:
                        "#ea580c",
                      fontWeight:
                        "600",
                    }}
                  >
                    Closing Meter Reading *
                  </label>

                  <input
                    id="closing-reading"
                    type="number"
                    step="0.01"
                    min={
                      selectedNozzle
                        ? opening +
                          0.01
                        : 0
                    }
                    value={
                      closingReading
                    }
                    onChange={(
                      event
                    ) =>
                      setClosingReading(
                        event.target
                          .value
                      )
                    }
                    disabled={
                      !selectedNozzle ||
                      loading
                    }
                    placeholder={
                      selectedNozzle
                        ? `Greater than ${opening.toFixed(
                            2
                          )}`
                        : "Select nozzle first"
                    }
                    required
                    style={{
                      borderColor:
                        closingReading
                          ? "#fdba74"
                          : undefined,
                      backgroundColor:
                        closingReading
                          ? "#fff7ed"
                          : undefined,
                    }}
                  />

                  {isEditMode && (
                    <small
                      style={{
                        display:
                          "block",
                        marginTop:
                          "6px",
                        opacity:
                          0.65,
                      }}
                    >
                      Changing the closing
                      reading updates the
                      corresponding fuel stock
                      and sale automatically.
                    </small>
                  )}

                </div>

                <div className="form-group">

                  <label
                    htmlFor="reading-date"
                  >
                    Date *
                  </label>

                  <input
                    id="reading-date"
                    type="date"
                    value={
                      date
                    }
                    onChange={(
                      event
                    ) =>
                      setDate(
                        event.target
                          .value
                      )
                    }
                    disabled={
                      loading ||
                      isEditMode
                    }
                    required
                  />

                  {isEditMode && (
                    <small
                      style={{
                        display:
                          "block",
                        marginTop:
                          "6px",
                        opacity:
                          0.65,
                      }}
                    >
                      Date is locked for
                      this saved reading.
                    </small>
                  )}

                </div>

                <div className="form-group">

                  <label
                    htmlFor="reading-time"
                  >
                    Reading Time *
                  </label>

                  <input
                    id="reading-time"
                    type="time"
                    value={
                      readingTime
                    }
                    onChange={(
                      event
                    ) =>
                      setReadingTime(
                        event.target
                          .value
                      )
                    }
                    disabled={
                      loading
                    }
                    required
                  />

                  <small
                    style={{
                      display:
                        "block",
                      marginTop:
                        "6px",
                      opacity:
                        0.65,
                    }}
                  >
                    Time recorded for this
                    meter reading.
                  </small>

                </div>

              </div>

              <div className="form-row">
                <div className="form-group">

                  <label htmlFor="reading-test-litres">
                    Test (Litres) *
                  </label>

                  <input
                    id="reading-test-litres"
                    type="number"
                    min="0"
                    max={grossLitres > 0 ? grossLitres : undefined}
                    step="0.01"
                    value={testLitres}
                    onChange={(event) =>
                      setTestLitres(event.target.value)
                    }
                    disabled={!selectedNozzle || loading}
                    required
                  />

                  <small
                    style={{
                      display: "block",
                      marginTop: "6px",
                      color: testExceedsGross ? "#dc2626" : undefined,
                    }}
                  >
                    {testExceedsGross
                      ? "Test litres cannot exceed gross litres."
                      : `Gross dispense: ${grossLitres.toFixed(2)} L. Test fuel is excluded from sales.`}
                  </small>

                </div>

                <div className="form-group">

                  <label
                    htmlFor="reading-note"
                  >
                    Note
                  </label>

                  <input
                    id="reading-note"
                    type="text"
                    value={
                      note
                    }
                    onChange={(
                      event
                    ) =>
                      setNote(
                        event.target
                          .value
                      )
                    }
                    placeholder="Optional note"
                    maxLength={
                      500
                    }
                    disabled={
                      loading
                    }
                  />

                </div>

              </div>

              {/* =================================================
                  SALE PREVIEW
              ================================================= */}

              {selectedNozzle &&
                grossLitres >
                  0 && (
                  <div
                    className="content-panel"
                    style={{
                      marginTop:
                        "16px",
                      padding:
                        "16px",
                    }}
                  >

                    <h3>
                      {isEditMode
                        ? "Updated Sale Preview"
                        : "Sale Preview"}
                    </h3>

                    <p>
                      <strong>
                        Shift:
                      </strong>{" "}
                      {
                        SHIFT_OPTIONS.find(
                          (
                            shift
                          ) =>
                            shift.value ===
                            shiftName
                        )?.label ||
                        "-"
                      }
                    </p>

                    <p>
                      <strong
                        style={{
                          color:
                            "#16a34a",
                        }}
                      >
                        Staff:
                      </strong>{" "}
                      {
                        selectedStaff
                          ? getEmployeeDisplayName(
                              selectedStaff
                            )
                          : "-"
                      }
                    </p>

                    <p>
                      <strong
                        style={{
                          color:
                            "#7c3aed",
                        }}
                      >
                        Fuel:
                      </strong>{" "}
                      {
                        selectedNozzle.fuelType
                      }
                    </p>

                    <p>
                      <strong
                        style={{
                          color:
                            "#2563eb",
                        }}
                      >
                        Opening:
                      </strong>{" "}
                      {opening.toFixed(
                        2
                      )}
                    </p>

                    <p>
                      <strong
                        style={{
                          color:
                            "#ea580c",
                        }}
                      >
                        Closing:
                      </strong>{" "}
                      {closing.toFixed(
                        2
                      )}
                    </p>

                    <p>
                      <strong
                        style={{
                          color:
                            "#e11d48",
                        }}
                      >
                        Gross Litres:
                      </strong>{" "}
                      {grossLitres.toFixed(
                        2
                      )}{" "}
                      L
                    </p>

                    <p>
                      <strong
                        style={{
                          color:
                            "#e11d48",
                        }}
                      >
                        Test Litres:
                      </strong>{" "}
                      {validTestLitres
                        ? testLitresValue.toFixed(2)
                        : "Invalid"}{" "}
                      L
                    </p>

                    <p>
                      <strong
                        style={{
                          color:
                            "#e11d48",
                        }}
                      >
                        Net Selling Litres:
                      </strong>{" "}
                      {litresSold.toFixed(
                        2
                      )}{" "}
                      L
                    </p>

                    <p>
                      <strong
                        style={{
                          color:
                            "#0891b2",
                        }}
                      >
                        Reading Time:
                      </strong>{" "}
                      {readingTime ||
                        "-"}
                    </p>

                    <p>
                      <strong
                        style={{
                          color:
                            "#0891b2",
                        }}
                      >
                        Price per Litre:
                      </strong>{" "}
                      {Number.isFinite(
                        pricePerLitre
                      )
                        ? `₹${pricePerLitre.toFixed(
                            2
                          )}`
                        : "Loading..."}
                    </p>

                    <p>
                      <strong
                        style={{
                          color:
                            "#1d4ed8",
                        }}
                      >
                        Estimated Total:
                      </strong>{" "}
                      {Number.isFinite(
                        pricePerLitre
                      )
                        ? `₹${previewAmount.toFixed(
                            2
                          )}`
                        : "Backend will calculate the amount"}
                    </p>

                    {isEditMode && (
                      <small>
                        The backend will
                        recalculate stock,
                        litres and sale amount
                        transactionally.
                      </small>
                    )}

                  </div>
                )}

              {/* =================================================
                  ACTIONS
              ================================================= */}

              <div className="modal-actions">

                <button
                  type="button"
                  className="secondary-button"
                  onClick={() =>
                    navigate(
                      "/nozzle/readings"
                    )
                  }
                  disabled={
                    loading
                  }
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="primary-button"
                  disabled={
                    loading ||
                    editLoading ||
                    !selectedNozzle ||
                    !shiftName ||
                    !selectedStaff ||
                    nozzles.length ===
                      0 ||
                    staff.length ===
                      0 ||
                    !isValidTime(
                      readingTime
                    )
                  }
                >
                  {loading
                    ? isEditMode
                      ? "Updating..."
                      : "Saving..."
                    : isEditMode
                      ? "Update Reading"
                      : "Save Reading"}
                </button>

              </div>

            </form>
          )}

        </div>

      </div>

    </div>
  );
};

export default AddReading;