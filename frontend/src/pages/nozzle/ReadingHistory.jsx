import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  NavLink,
} from "react-router-dom";

import toast from "react-hot-toast";

import {
  Plus,
  RefreshCw,
  Gauge,
  Fuel,
  Receipt,
  CalendarDays,
  FileDown,
  ChevronDown,
  ChevronUp,
  Eye,
  Pencil,
} from "lucide-react";

import {
  jsPDF,
} from "jspdf";

import autoTable from "jspdf-autotable";

import {
  getNozzleReadings,
} from "../../services/nozzleService";

import api from "../../services/api";

import shivshambhoLogo from "../../assets/logo.png";

/* =====================================================
   CONSTANTS
===================================================== */

const SHIFT_OPTIONS = [
  {
    value: "",
    label: "All Shifts",
  },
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

const DEFAULT_FILTERS = {
  dateFrom: "",
  dateTo: "",
  search: "",
  fuelType: "",
  shift: "",
  staffId: "",
  nozzleId: "",
};

/* =====================================================
   BASIC HELPERS
===================================================== */

const safeString = (
  value,
  fallback = ""
) => {
  if (
    value === null ||
    value === undefined
  ) {
    return fallback;
  }

  const text = String(value).trim();

  return text || fallback;
};

const toNumber = (value) => {
  const number = Number(value);

  return Number.isFinite(number)
    ? number
    : 0;
};

/* =====================================================
   RESPONSE NORMALIZER

   Supports all common response structures:
   1. []
   2. { readings: [] }
   3. { data: [] }
   4. { data: { readings: [] } }
   5. { data: { data: [] } }
   6. { history: [] }
===================================================== */

const normalizeListResponse = (data) => {
  if (Array.isArray(data)) {
    return data;
  }

  if (Array.isArray(data?.readings)) {
    return data.readings;
  }

  if (Array.isArray(data?.history)) {
    return data.history;
  }

  if (Array.isArray(data?.data)) {
    return data.data;
  }

  if (Array.isArray(data?.data?.readings)) {
    return data.data.readings;
  }

  if (Array.isArray(data?.data?.history)) {
    return data.data.history;
  }

  if (Array.isArray(data?.data?.data)) {
    return data.data.data;
  }

  return [];
};

/* =====================================================
   DATE HELPERS
===================================================== */

const getReadingDate = (reading) => {
  return (
    reading?.readingDate ||
    reading?.date ||
    reading?.transactionDate ||
    reading?.entryDate ||
    reading?.createdAt ||
    null
  );
};

const getDateOnly = (value) => {
  if (!value) {
    return null;
  }

  const stringValue = String(value);

  const simpleDate = stringValue.match(
    /^(\d{4})-(\d{2})-(\d{2})$/
  );

  if (simpleDate) {
    const [
      ,
      year,
      month,
      day,
    ] = simpleDate;

    return new Date(
      Number(year),
      Number(month) - 1,
      Number(day)
    );
  }

  const date = new Date(value);

  if (
    Number.isNaN(date.getTime())
  ) {
    return null;
  }

  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  );
};

const formatDate = (value) => {
  if (!value) {
    return "-";
  }

  const stringValue = String(value);

  const simpleDate = stringValue.match(
    /^(\d{4})-(\d{2})-(\d{2})$/
  );

  if (simpleDate) {
    const [
      ,
      year,
      month,
      day,
    ] = simpleDate;

    return `${day}/${month}/${year}`;
  }

  const date = new Date(value);

  if (
    Number.isNaN(date.getTime())
  ) {
    return stringValue;
  }

  return date.toLocaleDateString(
    "en-IN",
    {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }
  );
};

const formatReadingTime = (reading) => {
  const storedTime = String(
    reading?.readingTime || ""
  ).trim();
  const timeMatch = storedTime.match(
    /^([01]\d|2[0-3]):([0-5]\d)$/
  );

  if (timeMatch) {
    const hour = Number(timeMatch[1]);
    const hour12 = hour % 12 || 12;
    const period = hour >= 12 ? "PM" : "AM";

    return `${String(hour12).padStart(2, "0")}:${timeMatch[2]} ${period}`;
  }

  if (!reading?.createdAt) {
    return "-";
  }

  const createdAt = new Date(reading.createdAt);

  if (Number.isNaN(createdAt.getTime())) {
    return "-";
  }

  return new Intl.DateTimeFormat(
    "en-US",
    {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }
  ).format(createdAt);
};

const getTodayString = () => {
  const today = new Date();

  return [
    today.getFullYear(),
    String(
      today.getMonth() + 1
    ).padStart(2, "0"),
    String(
      today.getDate()
    ).padStart(2, "0"),
  ].join("-");
};

/* =====================================================
   FUEL
===================================================== */

const getFuelType = (reading) => {
  const fuel = String(
    reading?.fuelType ||
      reading?.fuel ||
      reading?.fuelName ||
      reading?.nozzleId?.fuelType ||
      ""
  )
    .trim()
    .toLowerCase();

  if (fuel === "petrol") {
    return "Petrol";
  }

  if (
    fuel === "diesel" ||
    fuel === "disel"
  ) {
    return "Diesel";
  }

  return "-";
};

/* =====================================================
   NOZZLE
===================================================== */

const getNozzleId = (reading) => {
  if (
    reading?.nozzleId &&
    typeof reading.nozzleId === "object"
  ) {
    return (
      reading.nozzleId?._id ||
      ""
    );
  }

  return reading?.nozzleId || "";
};

const getNozzleNumber = (reading) => {
  return (
    reading?.nozzleNumber ||
    reading?.nozzleId?.nozzleNumber ||
    reading?.nozzleId?.machineName ||
    reading?.nozzleId?.name ||
    "-"
  );
};

const getMachineName = (reading) => {
  return (
    reading?.machineName ||
    reading?.nozzleId?.machineId?.name ||
    reading?.nozzleId?.machineName ||
    "-"
  );
};

/* =====================================================
   STAFF
===================================================== */

const getStaffId = (reading) => {
  if (
    reading?.employeeId &&
    typeof reading.employeeId === "object"
  ) {
    return (
      reading.employeeId?._id ||
      ""
    );
  }

  if (reading?.employeeId) {
    return reading.employeeId;
  }

  if (
    reading?.staffId &&
    typeof reading.staffId === "object"
  ) {
    return (
      reading.staffId?._id ||
      ""
    );
  }

  return reading?.staffId || "";
};

const getStaffName = (reading) => {
  return (
    reading?.staffName ||
    reading?.employeeId?.name ||
    reading?.staffId?.name ||
    reading?.staffId?.fullName ||
    reading?.staffId?.email ||
    "-"
  );
};

/* =====================================================
   CREATED BY
===================================================== */

const getCreatedBy = (reading) => {
  if (
    typeof reading?.createdBy === "string"
  ) {
    return (
      reading.createdBy || "-"
    );
  }

  return (
    reading?.createdBy?.name ||
    reading?.createdBy?.fullName ||
    reading?.createdBy?.username ||
    reading?.createdBy?.email ||
    reading?.createdByName ||
    reading?.addedBy?.name ||
    reading?.addedBy?.username ||
    "-"
  );
};

/* =====================================================
   SHIFT
===================================================== */

const getShiftValue = (reading) => {
  return String(
    reading?.shift ||
      reading?.shiftName ||
      ""
  )
    .trim()
    .toLowerCase();
};

const getShiftLabel = (reading) => {
  const value =
    getShiftValue(reading);

  const found =
    SHIFT_OPTIONS.find(
      (item) =>
        item.value === value
    );

  if (found) {
    return found.label.replace(
      " Shift",
      ""
    );
  }

  if (!value) {
    return "-";
  }

  return (
    value.charAt(0).toUpperCase() +
    value.slice(1)
  );
};

/* =====================================================
   FORMATTERS
===================================================== */

const formatNumber = (value) => {
  return toNumber(value).toLocaleString(
    "en-IN",
    {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }
  );
};

const formatCurrency = (value) => {
  return new Intl.NumberFormat(
    "en-IN",
    {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }
  ).format(toNumber(value));
};

const formatPdfMoney = (value) => {
  return `INR ${toNumber(
    value
  ).toLocaleString(
    "en-IN",
    {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }
  )}`;
};

/* =====================================================
   PUMP HELPERS
===================================================== */

const getPumpName = (pump = {}) => {
  return safeString(
    pump?.pumpName ||
      pump?.name ||
      pump?.petrolPumpName ||
      "Petrol Pump"
  );
};

const getOwnerName = (pump = {}) => {
  return safeString(
    pump?.ownerName ||
      pump?.owner ||
      ""
  );
};

const getCompanyName = (pump = {}) => {
  return safeString(
    pump?.companyName ||
      pump?.oilCompanyName ||
      pump?.oilCompany ||
      ""
  );
};

const getPumpPhone = (pump = {}) => {
  return safeString(
    pump?.phone ||
      pump?.mobile ||
      pump?.mobileNumber ||
      ""
  );
};

const getPumpEmail = (pump = {}) => {
  return safeString(
    pump?.email || ""
  );
};

const getPumpGstin = (pump = {}) => {
  return safeString(
    pump?.gstin ||
      pump?.gstNo ||
      ""
  );
};

const getPumpAddress = (pump = {}) => {
  return safeString(
    pump?.address || ""
  );
};

const getPumpCity = (pump = {}) => {
  return safeString(
    pump?.city || ""
  );
};

const getPumpState = (pump = {}) => {
  return safeString(
    pump?.state || ""
  );
};

const getPumpPincode = (pump = {}) => {
  return safeString(
    pump?.pincode ||
      pump?.pinCode ||
      ""
  );
};

/* =====================================================
   LOGO HELPERS
===================================================== */

const resolveLogoValue = (value) => {
  if (!value) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "object") {
    return (
      value?.url ||
      value?.secure_url ||
      value?.secureUrl ||
      value?.path ||
      value?.src ||
      ""
    );
  }
  return "";
};

const OIL_PROVIDER_DOMAINS = {
  "indian oil": "iocl.com",
  "indianoil": "iocl.com",
  bpcl: "bharatpetroleum.in",
  "bharat petroleum": "bharatpetroleum.in",
  hpcl: "hindustanpetroleum.com",
  "hindustan petroleum": "hindustanpetroleum.com",
  nayara: "nayaraenergy.com",
  "nayara energy": "nayaraenergy.com",
  reliance: "ril.com",
  "reliance petroleum": "ril.com",
  shell: "shell.com",
  "jio bp": "jiobp.com",
  "jio-bp": "jiobp.com",
  "oil india": "oil-india.com",
  adani: "adani.com",
  gulf: "gulf.com",
};

const normalizeOilProvider = (value) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

const getOilProviderName = (pump = {}) =>
  safeString(
    pump?.oilCompanyName ||
      pump?.oilCompany ||
      pump?.companyName ||
      pump?.company ||
      pump?.provider ||
      ""
  );

const getOilProviderLogo = (pump = {}) => {
  const provider = normalizeOilProvider(
    getOilProviderName(pump)
  );

  const domain = OIL_PROVIDER_DOMAINS[provider];

  return domain
    ? `https://www.google.com/s2/favicons?domain=${domain}&sz=128`
    : "";
};

const getPumpLogo = (pump = {}) => {
  const directLogo = resolveLogoValue(
    pump?.logoUrl ||
      pump?.logoURL ||
      pump?.companyLogo ||
      pump?.pumpLogo ||
      pump?.logo
  );

  if (
    directLogo &&
    !directLogo.includes("/src/assets/logo.png")
  ) {
    return directLogo;
  }

  return getOilProviderLogo(pump);
};

const loadImageAsDataURL = async (source) => {
  if (!source) return "";

  try {
    const response = await fetch(source, {
      mode: "cors",
      cache: "no-cache",
    });

    if (!response.ok) {
      throw new Error(`Image request failed: ${response.status}`);
    }

    const blob = await response.blob();

    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result || "");
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch (directError) {
    try {
      const proxyUrl =
        `https://images.weserv.nl/?url=${encodeURIComponent(source)}`;

      const response = await fetch(proxyUrl, {
        cache: "no-cache",
      });

      if (!response.ok) {
        throw new Error(`Logo proxy request failed: ${response.status}`);
      }

      const blob = await response.blob();

      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result || "");
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch (proxyError) {
      console.warn(
        "PDF LOGO LOAD ERROR:",
        proxyError || directError
      );
      return "";
    }
  }
};

const getPdfImageFormat = (dataUrl) => {
  const match = String(dataUrl || "").match(
    /^data:image\/(png|jpe?g|webp)/i
  );

  if (!match) return "PNG";

  return /jpe?g/i.test(match[1]) ? "JPEG" : "PNG";
};

const addPdfImageSafe = (
  doc,
  dataUrl,
  x,
  y,
  width,
  height
) => {
  if (!dataUrl) return false;

  try {
    doc.addImage(
      dataUrl,
      getPdfImageFormat(dataUrl),
      x,
      y,
      width,
      height,
      undefined,
      "FAST"
    );
    return true;
  } catch (error) {
    console.warn("PDF LOGO DRAW ERROR:", error);
    return false;
  }
};

/* =====================================================
   DATE RANGE
===================================================== */

const getThisMonthRange = () => {
  const today = new Date();

  const year =
    today.getFullYear();

  const month =
    today.getMonth();

  return {
    from: new Date(
      year,
      month,
      1
    ),

    to: new Date(
      year,
      month,
      today.getDate()
    ),
  };
};

const getThisYearRange = () => {
  const today = new Date();

  const year =
    today.getFullYear();

  return {
    from: new Date(
      year,
      0,
      1
    ),

    to: new Date(
      year,
      today.getMonth(),
      today.getDate()
    ),
  };
};

/* =====================================================
   COMPONENT
===================================================== */

const ReadingHistory = () => {
  const [
    readings,
    setReadings,
  ] = useState([]);

  const [
    loading,
    setLoading,
  ] = useState(false);

  const [
    filters,
    setFilters,
  ] = useState(
    DEFAULT_FILTERS
  );

  const [
    pumpSettings,
    setPumpSettings,
  ] = useState({});

  const [
    showPdfOptions,
    setShowPdfOptions,
  ] = useState(false);

  const [
    pdfLoading,
    setPdfLoading,
  ] = useState(false);

  const [
    customFromDate,
    setCustomFromDate,
  ] = useState("");

  const [
    customToDate,
    setCustomToDate,
  ] = useState("");

  const [
    pagination,
    setPagination,
  ] = useState({
    page: 1,
    limit: 50,
    totalRecords: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPreviousPage: false,
  });

  const [
    loadError,
    setLoadError,
  ] = useState("");

  const [
    refreshVersion,
    setRefreshVersion,
  ] = useState(0);

  const [
    selectedReading,
    setSelectedReading,
  ] = useState(null);

  const mountedRef =
    useRef(false);

  const requestIdRef =
    useRef(0);

  /* ===================================================
     CLEANUP
  =================================================== */

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      requestIdRef.current += 1;
    };
  }, []);

  /* ===================================================
     LOAD SERVER-PAGINATED HISTORY
  =================================================== */

  useEffect(() => {
    const requestId = ++requestIdRef.current;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      if (!mountedRef.current) {
        return;
      }

      setLoading(true);
      setLoadError("");

      try {
        const response = await getNozzleReadings({
          ...filters,
          page: pagination.page,
          limit: pagination.limit,
          signal: controller.signal,
        });

        if (
          !mountedRef.current ||
          requestId !== requestIdRef.current
        ) {
          return;
        }

        setReadings(normalizeListResponse(response));

        const responsePagination =
          response?.pagination ||
          response?.data?.pagination;

        if (responsePagination) {
          setPagination((previous) => ({
            ...previous,
            ...responsePagination,
          }));
        }
      } catch (error) {
        if (
          controller.signal.aborted ||
          requestId !== requestIdRef.current ||
          !mountedRef.current
        ) {
          return;
        }

        const message =
          error?.response?.data?.message ||
          error?.message ||
          "Unable to load nozzle reading history";

        console.error("LOAD NOZZLE READING HISTORY ERROR:", error);
        setLoadError(message);
        toast.error(message);
      } finally {
        if (
          mountedRef.current &&
          requestId === requestIdRef.current
        ) {
          setLoading(false);
        }
      }
    }, 100);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
      requestIdRef.current += 1;
    };
  }, [
    filters,
    pagination.page,
    pagination.limit,
    refreshVersion,
  ]);

  /* ===================================================
     LOAD PUMP SETTINGS
  =================================================== */

  const loadPumpSettings =
    useCallback(
      async () => {
        try {
          const response =
            await api.get(
              "/settings/pump"
            );

          const settings =
            response?.settings ||
            response?.data?.settings ||
            response?.data?.pump ||
            response?.data ||
            {};

          if (
            mountedRef.current
          ) {
            setPumpSettings(
              settings || {}
            );
          }
        } catch (error) {
          console.warn(
            "LOAD PUMP SETTINGS ERROR:",
            error
          );

          if (
            mountedRef.current
          ) {
            setPumpSettings({});
          }
        }
      },
      []
    );

  /* ===================================================
     INITIAL LOAD
  =================================================== */

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadPumpSettings();
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    loadPumpSettings,
  ]);

  /* ===================================================
     MANUAL REFRESH
  =================================================== */

  const handleRefresh =
    useCallback(() => {
      setRefreshVersion((previous) => previous + 1);
    }, []);

  /* ===================================================
     NOZZLE OPTIONS
  =================================================== */

  const nozzleOptions =
    useMemo(() => {
      const map = new Map();

      readings.forEach(
        (reading) => {
          const nozzle =
            reading?.nozzleId &&
            typeof reading.nozzleId ===
              "object"
              ? reading.nozzleId
              : {};

          const id = String(
            nozzle?._id ||
              getNozzleId(
                reading
              ) ||
              ""
          );

          const name =
            nozzle?.nozzleNumber ||
            reading?.nozzleNumber ||
            nozzle?.machineName ||
            nozzle?.name ||
            "-";

          if (
            id &&
            id !==
              "[object Object]" &&
            !map.has(id)
          ) {
            map.set(
              id,
              {
                id,
                name,
              }
            );
          }
        }
      );

      return Array.from(
        map.values()
      ).sort(
        (a, b) =>
          String(
            a.name
          ).localeCompare(
            String(
              b.name
            ),
            undefined,
            {
              numeric: true,
            }
          )
      );
    }, [
      readings,
    ]);

  /* ===================================================
     STAFF OPTIONS
  =================================================== */

  const staffOptions =
    useMemo(() => {
      const map = new Map();

      readings.forEach(
        (reading) => {
          const staff =
            reading?.employeeId &&
            typeof reading.employeeId ===
              "object"
              ? reading.employeeId
              : {};

          const id = String(
            staff?._id ||
              getStaffId(
                reading
              ) ||
              ""
          );

          const name =
            reading?.staffName ||
            staff?.name ||
            staff?.fullName ||
            staff?.email ||
            "Unknown Staff";

          if (
            id &&
            id !==
              "[object Object]" &&
            !map.has(id)
          ) {
            map.set(
              id,
              {
                id,
                name,
              }
            );
          }
        }
      );

      return Array.from(
        map.values()
      ).sort(
        (a, b) =>
          String(
            a.name
          ).localeCompare(
            String(
              b.name
            )
          )
      );
    }, [
      readings,
    ]);

  /* ===================================================
     FILTER HANDLER
  =================================================== */

  const handleFilterChange =
    useCallback(
      (event) => {
        const {
          name,
          value,
        } = event.target;

        setFilters(
          (previous) => ({
            ...previous,
            [name]: value,
          })
        );

        setPagination((previous) => ({
          ...previous,
          page: 1,
        }));
      },
      []
    );

  /* ===================================================
     CLEAR FILTERS
  =================================================== */

  const clearFilters =
    useCallback(() => {
      setFilters({
        ...DEFAULT_FILTERS,
      });
      setPagination((previous) => ({
        ...previous,
        page: 1,
      }));
    }, []);

  /* ===================================================
     SERVER-FILTERED PAGE
  =================================================== */

  const filteredReadings =
    useMemo(() => {
      return readings;
    }, [readings]);

  /* ===================================================
     TOTALS
  =================================================== */

  const totals =
    useMemo(() => {
      return filteredReadings.reduce(
        (
          result,
          reading
        ) => {
          result.litres +=
            toNumber(
              reading?.litresSold
            );

          result.amount +=
            toNumber(
              reading?.totalAmount
            );

          return result;
        },
        {
          litres: 0,
          amount: 0,
        }
      );
    }, [
      filteredReadings,
    ]);

  const petrolLitres =
    useMemo(() => {
      return filteredReadings.reduce(
        (
          total,
          reading
        ) => {
          if (
            getFuelType(
              reading
            ) ===
            "Petrol"
          ) {
            return (
              total +
              toNumber(
                reading?.litresSold
              )
            );
          }

          return total;
        },
        0
      );
    }, [
      filteredReadings,
    ]);

  const dieselLitres =
    useMemo(() => {
      return filteredReadings.reduce(
        (
          total,
          reading
        ) => {
          if (
            getFuelType(
              reading
            ) ===
            "Diesel"
          ) {
            return (
              total +
              toNumber(
                reading?.litresSold
              )
            );
          }

          return total;
        },
        0
      );
    }, [
      filteredReadings,
    ]);

  const machineSummaries =
    useMemo(() => {
      const summaries = new Map();

      filteredReadings.forEach((reading) => {
        const nozzleId = String(
          getNozzleId(reading) || ""
        );
        const machineName =
          reading?.machineName ||
          reading?.nozzleName ||
          reading?.nozzleId?.machineName ||
          reading?.nozzleId?.name ||
          "";
        const key = machineName || nozzleId || getNozzleNumber(reading);

        if (!summaries.has(key)) {
          summaries.set(key, {
            key,
            machineName:
              machineName ||
              `Nozzle ${getNozzleNumber(reading)}`,
            msSales: 0,
            hsSales: 0,
            totalSales: 0,
          });
        }

        const summary = summaries.get(key);
        const amount = toNumber(reading?.totalAmount);
        const fuelType = getFuelType(reading);

        if (fuelType === "Petrol") {
          summary.msSales += amount;
        } else if (fuelType === "Diesel") {
          summary.hsSales += amount;
        }

        summary.totalSales += amount;
      });

      return Array.from(summaries.values()).sort(
        (left, right) =>
          left.machineName.localeCompare(right.machineName)
      );
    }, [filteredReadings]);

  /* ===================================================
     PDF DATE FILTER

     PDF ALSO USES THE COMPLETE LOCAL HISTORY.

     NO EXTRA API REQUEST.
  =================================================== */

  const filterReadingsByDate =
    useCallback(
      (
        from,
        to
      ) => {
        const start =
          getDateOnly(from);

        const end =
          getDateOnly(to);

        if (
          !start ||
          !end
        ) {
          return [];
        }

        return readings
          .filter(
            (reading) => {
              const readingDate =
                getDateOnly(
                  getReadingDate(
                    reading
                  )
                );

              if (
                !readingDate
              ) {
                return false;
              }

              return (
                readingDate >=
                  start &&
                readingDate <=
                  end
              );
            }
          )
          .sort(
            (a, b) => {
              const dateA =
                getDateOnly(
                  getReadingDate(
                    a
                  )
                )?.getTime() || 0;

              const dateB =
                getDateOnly(
                  getReadingDate(
                    b
                  )
                )?.getTime() || 0;

              return (
                dateA -
                dateB
              );
            }
          );
      },
      [
        readings,
      ]
    );

  /* ===================================================
     PDF GENERATION
  =================================================== */

  const generateReadingPDF =
    useCallback(
      async (
        reportReadings,
        fromDate,
        toDate,
        reportTitle
      ) => {
        const doc =
          new jsPDF({
            orientation:
              "portrait",
            unit: "mm",
            format: "a4",
            compress: true,
          });

        const pageWidth =
          doc.internal.pageSize.getWidth();

        const pageHeight =
          doc.internal.pageSize.getHeight();

        const pumpLogoSource =
          getPumpLogo(pumpSettings);

        const [
          pumpLogoData,
          shivshambhoLogoData,
        ] = await Promise.all([
          loadImageAsDataURL(pumpLogoSource),
          loadImageAsDataURL(shivshambhoLogo),
        ]);

        const pumpName =
          getPumpName(
            pumpSettings
          );

        const ownerName =
          getOwnerName(
            pumpSettings
          );

        const companyName =
          getCompanyName(
            pumpSettings
          );

        const oilProviderName =
          getOilProviderName(
            pumpSettings
          );

        const phone =
          getPumpPhone(
            pumpSettings
          );

        const email =
          getPumpEmail(
            pumpSettings
          );

        const gstin =
          getPumpGstin(
            pumpSettings
          );

        const address =
          getPumpAddress(
            pumpSettings
          );

        const location =
          [
            getPumpCity(
              pumpSettings
            ),
            getPumpState(
              pumpSettings
            ),
            getPumpPincode(
              pumpSettings
            ),
          ]
            .filter(Boolean)
            .join(", ");

        const periodLabel =
          `${formatDate(
            fromDate
          )} - ${formatDate(
            toDate
          )}`;

        /* ==========================================
           HEADER
        ========================================== */

        doc.setDrawColor(
          203,
          213,
          225
        );

        doc.setLineWidth(
          0.35
        );

        doc.rect(
          5,
          5,
          pageWidth - 10,
          pageHeight - 10
        );

        doc.setTextColor(
          17,
          24,
          39
        );

        addPdfImageSafe(
          doc,
          pumpLogoData,
          13,
          12,
          24,
          24
        );

        doc.setFont(
          "helvetica",
          "normal"
        );

        doc.setFontSize(8);

        doc.text(
          [
            pumpName,
            oilProviderName &&
            oilProviderName !== pumpName
              ? oilProviderName
              : "",
          ]
            .filter(Boolean)
            .join(" | "),
          pageWidth / 2,
          12,
          {
            align: "center",
            maxWidth: 105,
          }
        );

        doc.setFontSize(9);

        doc.setFont(
          "helvetica",
          "normal"
        );

        doc.text(
          "NOZZLE READING REPORT",
          pageWidth - 14,
          12,
          {
            align: "right",
          }
        );

        doc.setTextColor(
          17,
          24,
          39
        );

        doc.setFont(
          "helvetica",
          "bold"
        );

        doc.setFontSize(15);

        doc.text(
          pumpName,
          pageWidth / 2,
          19,
          {
            align: "center",
          }
        );

        doc.setFont(
          "helvetica",
          "normal"
        );

        doc.setFontSize(8.5);

        let infoY = 29;

        if (companyName) {
          doc.text(
            `DEALER - ${companyName.toUpperCase()}`,
            pageWidth / 2,
            24,
            {
              align: "center",
            }
          );

          infoY += 5;
        }

        if (
          address ||
          location
        ) {
          doc.text(
            [
              address,
              location,
            ]
              .filter(Boolean)
              .join(" | "),
            pageWidth / 2,
            30,
            {
              align: "center",
              maxWidth: 150,
            }
          );

          infoY += 5;
        }

        const headerContact =
          [
            ownerName
              ? `Owner: ${ownerName}`
              : "",
            phone
              ? `PH ${phone}`
              : "",
            email
              ? `Email: ${email}`
              : "",
            gstin
              ? `GSTIN-${gstin}`
              : "",
          ]
            .filter(Boolean)
            .join(" | ");

        if (headerContact) {
          doc.setFontSize(7);
          doc.text(
            headerContact,
            pageWidth / 2,
            39,
            {
              align: "center",
              maxWidth: 175,
            }
          );
        }

        doc.setFont(
          "helvetica",
          "bold"
        );

        doc.setFontSize(10);

        doc.text(
          reportTitle,
          pageWidth / 2,
          43,
          {
            align: "center",
          }
        );

        doc.setFont(
          "helvetica",
          "normal"
        );

        doc.setFontSize(8.5);

        doc.setFillColor(
          234,
          242,
          246
        );

        doc.setDrawColor(
          203,
          213,
          225
        );

        doc.rect(
          10,
          48,
          pageWidth - 20,
          19,
          "FD"
        );

        doc.setFont(
          "helvetica",
          "bold"
        );

        doc.setFontSize(6);

        doc.setTextColor(
          100,
          116,
          139
        );

        doc.text(
          "REPORT TYPE",
          15,
          55
        );

        doc.text(
          "REPORT PERIOD",
          75,
          55
        );

        doc.text(
          "GENERATED ON",
          150,
          55
        );

        doc.setFont(
          "helvetica",
          "normal"
        );

        doc.setFontSize(7);

        doc.setTextColor(
          17,
          24,
          39
        );

        doc.text(
          reportTitle,
          15,
          62
        );

        doc.text(
          periodLabel,
          75,
          62
        );

        doc.text(
          formatDate(new Date()),
          150,
          62
        );

        /* ==========================================
           SUMMARY
        ========================================== */

        const summaryY =
          Math.max(
            75,
            infoY + 8
          );

        const reportPetrol =
          reportReadings.reduce(
            (
              total,
              reading
            ) =>
              total +
              (
                getFuelType(
                  reading
                ) ===
                "Petrol"
                  ? toNumber(
                      reading?.litresSold
                    )
                  : 0
              ),
            0
          );

        const reportDiesel =
          reportReadings.reduce(
            (
              total,
              reading
            ) =>
              total +
              (
                getFuelType(
                  reading
                ) ===
                "Diesel"
                  ? toNumber(
                      reading?.litresSold
                    )
                  : 0
              ),
            0
          );

        const reportAmount =
          reportReadings.reduce(
            (
              total,
              reading
            ) =>
              total +
              toNumber(
                reading?.totalAmount
              ),
            0
          );

        doc.setFillColor(
          234,
          242,
          246
        );

        doc.setDrawColor(
          203,
          213,
          225
        );

        doc.rect(
          10,
          summaryY,
          pageWidth - 20,
          8,
          "FD"
        );

        doc.setFont(
          "helvetica",
          "bold"
        );

        doc.setFontSize(8);

        doc.setTextColor(
          17,
          24,
          39
        );

        doc.text(
          "READING SUMMARY",
          13,
          summaryY + 5.5
        );

        autoTable(
          doc,
          {
            startY:
              summaryY + 10,

            margin: {
              left: 10,
              right: 10,
            },

            tableWidth:
              pageWidth - 20,

            theme: "grid",

            head: [[
              "RECORDS",
              "PETROL",
              "DIESEL",
              "TOTAL SALES",
            ]],

            body: [[
              String(
                reportReadings.length
              ),
              `${formatNumber(
                reportPetrol
              )} L`,
              `${formatNumber(
                reportDiesel
              )} L`,
              formatPdfMoney(
                reportAmount
              ),
            ]],

            styles: {
              font: "helvetica",
              fontSize: 6.5,
              textColor: [17, 24, 39],
              lineColor: [203, 213, 225],
              lineWidth: 0.3,
              cellPadding: 2,
              halign: "center",
              valign: "middle",
            },

            headStyles: {
              fillColor: [15, 61, 86],
              textColor: [255, 255, 255],
              fontStyle: "bold",
              fontSize: 6,
              halign: "center",
            },

            bodyStyles: {
              fillColor: [255, 255, 255],
              fontSize: 7,
            },
          }
        );

        const summaryTableEndY =
          doc.lastAutoTable.finalY + 7;

        doc.setFillColor(
          234,
          242,
          246
        );

        doc.setDrawColor(
          203,
          213,
          225
        );

        doc.rect(
          10,
          summaryTableEndY,
          pageWidth - 20,
          8,
          "FD"
        );

        doc.setFont(
          "helvetica",
          "bold"
        );

        doc.setFontSize(8);

        doc.setTextColor(
          17,
          24,
          39
        );

        doc.text(
          "READING TRANSACTION HISTORY",
          13,
          summaryTableEndY + 5.5
        );

        const tableStartY =
          summaryTableEndY + 9;

        /* ==========================================
           TABLE
        ========================================== */

        const tableRows =
          reportReadings.map(
            (
              reading,
              index
            ) => [
              index + 1,

              formatDate(
                getReadingDate(
                  reading
                )
              ),

              getNozzleNumber(
                reading
              ),

              getFuelType(
                reading
              ),

              getShiftLabel(
                reading
              ),

              getStaffName(
                reading
              ),

              formatNumber(
                reading?.openingReading
              ),

              formatNumber(
                reading?.closingReading
              ),

              formatNumber(
                reading?.testLitres ?? 0
              ),

              `${formatNumber(
                reading?.litresSold
              )} L`,

              formatPdfMoney(
                reading?.totalAmount
              ),

              getCreatedBy(
                reading
              ),
            ]
          );

        const tableChunks = [];

        for (
          let index = 0;
          index < tableRows.length;
          index += 25
        ) {
          tableChunks.push(
            tableRows.slice(
              index,
              index + 25
            )
          );
        }

        tableChunks.forEach(
          (chunk, chunkIndex) => {
            if (chunkIndex > 0) {
              doc.addPage();
            }

            const chunkStartY =
              chunkIndex === 0
                ? tableStartY
                : 18;

            autoTable(
              doc,
              {
                startY:
                  chunkStartY,

                margin: {
                  left: 10,
                  right: 10,
                  bottom: 22,
                },

                tableWidth:
                  pageWidth - 20,

                pageBreak:
                  "avoid",

                rowPageBreak:
                  "avoid",

            head: [
              [
                "#",
                "Date",
                "Nozzle",
                "Fuel",
                "Shift",
                "Employee Name",
                "Opening",
                "Closing",
                "Test (L)",
                "Net Litres Sold",
                "Amount",
                "Added By",
              ],
            ],

                body:
                  chunk,

            theme:
              "grid",

            styles: {
              font:
                "helvetica",
              fontSize:
                5.5,
              cellPadding:
                1.3,
              textColor:
                [
                  17,
                  24,
                  39,
                ],
              lineColor:
                [
                  203,
                  213,
                  225,
                ],
              lineWidth:
                0.15,
              valign:
                "middle",
              overflow:
                "ellipsize",
            },

            headStyles: {
              fillColor:
                [
                  15,
                  61,
                  86,
                ],
              textColor:
                [
                  255,
                  255,
                  255,
                ],
              fontStyle:
                "bold",
              fontSize:
                5.2,
              halign:
                "center",
            },

            alternateRowStyles: {
              fillColor:
                [
                  248,
                  250,
                  252,
                ],
            },

            columnStyles: {
              0: {
                halign:
                  "center",
                cellWidth:
                  5,
              },

              1: {
                cellWidth: 14,
              },

              2: {
                cellWidth: 12,
              },

              3: {
                cellWidth: 12,
              },

              4: {
                cellWidth: 13,
              },

              5: {
                cellWidth: 18,
                overflow:
                  "ellipsize",
              },

              6: {
                halign:
                  "right",
                cellWidth: 15,
              },

              7: {
                halign:
                  "right",
                cellWidth: 15,
              },

              8: {
                halign:
                  "right",
                cellWidth: 18,
              },

              9: {
                halign:
                  "right",
                cellWidth: 20,
              },

              10: {
                cellWidth: 14,
              },

              11: {
                cellWidth: 19,
                overflow:
                  "ellipsize",
              },
            },

                didDrawPage:
                  () => {
                    if (
                      chunkIndex !==
                      tableChunks.length - 1
                    ) {
                      return;
                    }

                const pageNumber =
                  doc.internal.getNumberOfPages();

                const footerY =
                  pageHeight - 14;

                doc.setDrawColor(
                  203,
                  213,
                  225
                );

                doc.line(
                  14,
                  footerY - 7,
                  pageWidth - 14,
                  footerY - 7
                );

                doc.setTextColor(
                  100,
                  116,
                  139
                );

                doc.setFontSize(7);

                doc.setFont(
                  "helvetica",
                  "normal"
                );

                const footerLogoWidth =
                  14;

                addPdfImageSafe(
                  doc,
                  shivshambhoLogoData,
                  pageWidth / 2 - 31,
                  footerY - 6,
                  footerLogoWidth,
                  14
                );

                doc.setFont(
                  "helvetica",
                  "bold"
                );

                doc.setFontSize(7);

                doc.setTextColor(
                  15,
                  61,
                  86
                );

                doc.text(
                  "SHIVSHAMBHO",
                  pageWidth / 2 - 18,
                  footerY + 2
                );

                doc.setFont(
                  "helvetica",
                  "normal"
                );

                doc.setFontSize(5.5);

                doc.setTextColor(
                  100,
                  116,
                  139
                );

                doc.text(
                  `Petrol Pump Management System | ${pumpName}`,
                  pageWidth / 2,
                  footerY + 6,
                  {
                    align: "center",
                  }
                );

                doc.text(
                  `Page ${pageNumber} of ${pageNumber}`,
                  pageWidth - 8,
                  footerY + 2,
                  {
                    align: "right",
                  }
                );
                  },
              }
            );
          }
        );

        /* ==========================================
           FILE NAME
        ========================================== */

        const safePumpName =
          String(
            pumpName
          )
            .replace(
              /[^a-zA-Z0-9]+/g,
              "_"
            )
            .replace(
              /^_+|_+$/g,
              ""
            ) ||
          "Petrol_Pump";

        doc.save(
          `Nozzle_Reading_Report_${safePumpName}_${getTodayString()}.pdf`
        );
      },
      [
        pumpSettings,
      ]
    );

  /* ===================================================
     RUN PDF
  =================================================== */

  const runPdfGeneration =
    useCallback(
      async (
        from,
        to,
        title
      ) => {
        try {
          setPdfLoading(true);

          const filtered =
            filterReadingsByDate(
              from,
              to
            );

          await generateReadingPDF(
            filtered,
            from,
            to,
            title
          );

          toast.success(
            "Nozzle reading PDF generated successfully."
          );

          setShowPdfOptions(false);
        } catch (error) {
          console.error(
            "NOZZLE PDF GENERATION ERROR:",
            error
          );

          toast.error(
            error?.message ||
              "Failed to generate nozzle reading PDF"
          );
        } finally {
          setPdfLoading(false);
        }
      },
      [
        filterReadingsByDate,
        generateReadingPDF,
      ]
    );

  /* ===================================================
     THIS MONTH PDF
  =================================================== */

  const handleThisMonthPDF =
    useCallback(() => {
      const {
        from,
        to,
      } =
        getThisMonthRange();

      runPdfGeneration(
        from,
        to,
        "This Month"
      );
    }, [
      runPdfGeneration,
    ]);

  /* ===================================================
     THIS YEAR PDF
  =================================================== */

  const handleThisYearPDF =
    useCallback(() => {
      const {
        from,
        to,
      } =
        getThisYearRange();

      runPdfGeneration(
        from,
        to,
        "This Year"
      );
    }, [
      runPdfGeneration,
    ]);

  /* ===================================================
     CUSTOM PDF
  =================================================== */

  const handleCustomPDF =
    useCallback(() => {
      if (
        !customFromDate ||
        !customToDate
      ) {
        toast.error(
          "Please select both From and To dates."
        );

        return;
      }

      const from =
        new Date(
          `${customFromDate}T00:00:00`
        );

      const to =
        new Date(
          `${customToDate}T23:59:59`
        );

      if (
        Number.isNaN(
          from.getTime()
        ) ||
        Number.isNaN(
          to.getTime()
        )
      ) {
        toast.error(
          "Please select valid dates."
        );

        return;
      }

      if (from > to) {
        toast.error(
          "From date cannot be after To date."
        );

        return;
      }

      const today =
        new Date();

      today.setHours(
        23,
        59,
        59,
        999
      );

      if (to > today) {
        toast.error(
          "To date cannot be in the future."
        );

        return;
      }

      runPdfGeneration(
        from,
        to,
        "Custom Date Range"
      );
    }, [
      customFromDate,
      customToDate,
      runPdfGeneration,
    ]);

  /* ===================================================
     UI
  =================================================== */

  return (
    <div className="page-container">

      {/* HEADER */}

      <div className="page-header">

        <div>
          <h1>
            Reading History
          </h1>

          <p>
            View complete nozzle
            meter reading history.
          </p>
        </div>

        <div
          style={{
            display: "flex",
            gap: "10px",
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >

          {/* REFRESH */}

          <button
            type="button"
            className="secondary-button"
            onClick={
              handleRefresh
            }
            disabled={loading}
          >
            <RefreshCw
              size={17}
              className={
                loading
                  ? "animate-spin"
                  : ""
              }
            />

            {loading
              ? "Refreshing..."
              : "Refresh"}
          </button>

          {/* ADD READING */}

          <NavLink
            to="/nozzle/readings/add"
            className="primary-button"
          >
            <Plus size={17} />
            Add Reading
          </NavLink>

          {/* PDF */}

          <div
            style={{
              position: "relative",
            }}
          >

            <button
              type="button"
              className="secondary-button"
              onClick={() =>
                setShowPdfOptions(
                  (previous) =>
                    !previous
                )
              }
              disabled={
                loading ||
                pdfLoading
              }
            >
              {pdfLoading ? (
                <RefreshCw
                  size={17}
                  className="animate-spin"
                />
              ) : (
                <FileDown
                  size={17}
                />
              )}

              Download PDF

              {showPdfOptions ? (
                <ChevronUp
                  size={15}
                />
              ) : (
                <ChevronDown
                  size={15}
                />
              )}
            </button>

            {showPdfOptions && (
              <div
                style={{
                  position:
                    "absolute",
                  top:
                    "calc(100% + 8px)",
                  right: 0,
                  zIndex: 200,
                  width: "310px",
                  maxWidth:
                    "calc(100vw - 30px)",
                  background:
                    "#ffffff",
                  border:
                    "1px solid #e5e7eb",
                  borderRadius:
                    "12px",
                  boxShadow:
                    "0 14px 35px rgba(0, 0, 0, 0.16)",
                  padding: "14px",
                }}
              >

                <div
                  style={{
                    marginBottom:
                      "12px",
                    paddingBottom:
                      "10px",
                    borderBottom:
                      "1px solid #e5e7eb",
                  }}
                >
                  <strong
                    style={{
                      display: "block",
                      fontSize: "15px",
                    }}
                  >
                    Download Reading Report
                  </strong>

                  <small
                    style={{
                      color: "#6b7280",
                      display: "block",
                      marginTop: "4px",
                    }}
                  >
                    Select the period
                    for the PDF report.
                  </small>
                </div>

                <button
                  type="button"
                  onClick={
                    handleThisMonthPDF
                  }
                  disabled={
                    pdfLoading ||
                    readings.length ===
                      0
                  }
                  style={{
                    width: "100%",
                    border:
                      "1px solid #e5e7eb",
                    background:
                      "#ffffff",
                    borderRadius:
                      "8px",
                    padding:
                      "10px 12px",
                    cursor:
                      pdfLoading
                        ? "not-allowed"
                        : "pointer",
                    display:
                      "flex",
                    alignItems:
                      "center",
                    gap: "10px",
                    textAlign:
                      "left",
                    marginBottom:
                      "8px",
                  }}
                >
                  <CalendarDays
                    size={17}
                  />

                  <span>
                    <strong
                      style={{
                        display:
                          "block",
                      }}
                    >
                      This Month
                    </strong>

                    <small
                      style={{
                        color:
                          "#6b7280",
                      }}
                    >
                      Download current
                      month's readings
                    </small>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={
                    handleThisYearPDF
                  }
                  disabled={
                    pdfLoading ||
                    readings.length ===
                      0
                  }
                  style={{
                    width: "100%",
                    border:
                      "1px solid #e5e7eb",
                    background:
                      "#ffffff",
                    borderRadius:
                      "8px",
                    padding:
                      "10px 12px",
                    cursor:
                      pdfLoading
                        ? "not-allowed"
                        : "pointer",
                    display:
                      "flex",
                    alignItems:
                      "center",
                    gap: "10px",
                    textAlign:
                      "left",
                    marginBottom:
                      "12px",
                  }}
                >
                  <CalendarDays
                    size={17}
                  />

                  <span>
                    <strong
                      style={{
                        display:
                          "block",
                      }}
                    >
                      This Year
                    </strong>

                    <small
                      style={{
                        color:
                          "#6b7280",
                      }}
                    >
                      Download current
                      year's readings
                    </small>
                  </span>
                </button>

                <div
                  style={{
                    borderTop:
                      "1px solid #e5e7eb",
                    paddingTop:
                      "12px",
                  }}
                >

                  <strong
                    style={{
                      display:
                        "block",
                      fontSize:
                        "14px",
                      marginBottom:
                        "9px",
                    }}
                  >
                    Custom Date Range
                  </strong>

                  <div
                    style={{
                      display:
                        "grid",
                      gridTemplateColumns:
                        "1fr 1fr",
                      gap: "8px",
                    }}
                  >

                    <div>
                      <label
                        style={{
                          display:
                            "block",
                          fontSize:
                            "12px",
                          color:
                            "#6b7280",
                          marginBottom:
                            "4px",
                        }}
                      >
                        From
                      </label>

                      <input
                        type="date"
                        value={
                          customFromDate
                        }
                        max={
                          customToDate ||
                          getTodayString()
                        }
                        onChange={(
                          event
                        ) =>
                          setCustomFromDate(
                            event
                              .target
                              .value
                          )
                        }
                        style={{
                          width:
                            "100%",
                          boxSizing:
                            "border-box",
                          padding:
                            "8px",
                          border:
                            "1px solid #d1d5db",
                          borderRadius:
                            "7px",
                          fontSize:
                            "12px",
                        }}
                      />
                    </div>

                    <div>
                      <label
                        style={{
                          display:
                            "block",
                          fontSize:
                            "12px",
                          color:
                            "#6b7280",
                          marginBottom:
                            "4px",
                        }}
                      >
                        To
                      </label>

                      <input
                        type="date"
                        value={
                          customToDate
                        }
                        min={
                          customFromDate ||
                          undefined
                        }
                        max={
                          getTodayString()
                        }
                        onChange={(
                          event
                        ) =>
                          setCustomToDate(
                            event
                              .target
                              .value
                          )
                        }
                        style={{
                          width:
                            "100%",
                          boxSizing:
                            "border-box",
                          padding:
                            "8px",
                          border:
                            "1px solid #d1d5db",
                          borderRadius:
                            "7px",
                          fontSize:
                            "12px",
                        }}
                      />
                    </div>

                  </div>

                  <button
                    type="button"
                    className="primary-button"
                    onClick={
                      handleCustomPDF
                    }
                    disabled={
                      pdfLoading ||
                      !customFromDate ||
                      !customToDate ||
                      readings.length ===
                        0
                    }
                    style={{
                      width: "100%",
                      justifyContent:
                        "center",
                      marginTop:
                        "10px",
                    }}
                  >
                    <FileDown
                      size={16}
                    />

                    {pdfLoading
                      ? "Generating..."
                      : "Download Custom PDF"}
                  </button>

                </div>

              </div>
            )}

          </div>

        </div>

      </div>

      {/* FILTERS */}

      <div
        className="content-panel"
        style={{
          marginBottom:
            "18px",
        }}
      >

        <div className="content-panel-header">

          <div>
            <h2>
              Reading Filters
            </h2>

            <p>
              Search by machine or nozzle, then filter by date range, fuel type, shift, or staff.
            </p>
          </div>

          <button
            type="button"
            className="secondary-button"
            onClick={
              clearFilters
            }
            disabled={
              loading
            }
          >
            Clear Filters
          </button>

        </div>

        <div
          style={{
            display:
              "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(160px, 1fr))",
            gap: "12px",
            padding:
              "0 18px 18px",
          }}
        >

          <div className="form-group">
            <label htmlFor="reading-filter-search">
              Machine or Nozzle
            </label>

            <input
              id="reading-filter-search"
              type="search"
              name="search"
              value={filters.search}
              placeholder="Search machine/nozzle"
              onChange={handleFilterChange}
            />
          </div>

          <div className="form-group">
            <label htmlFor="reading-filter-date-from">
              From Date
            </label>

            <input
              id="reading-filter-date-from"
              type="date"
              name="dateFrom"
              value={filters.dateFrom}
              max={filters.dateTo || undefined}
              onChange={handleFilterChange}
            />
          </div>

          <div className="form-group">
            <label htmlFor="reading-filter-date-to">
              To Date
            </label>

            <input
              id="reading-filter-date-to"
              type="date"
              name="dateTo"
              value={filters.dateTo}
              min={filters.dateFrom || undefined}
              onChange={handleFilterChange}
            />
          </div>

          <div className="form-group">
            <label htmlFor="reading-filter-fuel">
              Fuel Type
            </label>

            <select
              id="reading-filter-fuel"
              name="fuelType"
              value={filters.fuelType}
              onChange={handleFilterChange}
            >
              <option value="">All Fuel Types</option>
              <option value="petrol">MS (Petrol)</option>
              <option value="diesel">HS (Diesel)</option>
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="reading-filter-shift">
              Shift
            </label>

            <select
              id="reading-filter-shift"
              name="shift"
              value={
                filters.shift
              }
              onChange={
                handleFilterChange
              }
            >
              {SHIFT_OPTIONS.map(
                (option) => (
                  <option
                    key={
                      option.value
                    }
                    value={
                      option.value
                    }
                  >
                    {
                      option.label
                    }
                  </option>
                )
              )}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="reading-filter-staff">
              Staff
            </label>

            <select
              id="reading-filter-staff"
              name="staffId"
              value={
                filters.staffId
              }
              onChange={
                handleFilterChange
              }
            >
              <option value="">
                All Staff
              </option>

              {staffOptions.map(
                (staff) => (
                  <option
                    key={
                      staff.id
                    }
                    value={
                      staff.id
                    }
                  >
                    {
                      staff.name
                    }
                  </option>
                )
              )}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="reading-filter-nozzle">
              Nozzle
            </label>

            <select
              id="reading-filter-nozzle"
              name="nozzleId"
              value={
                filters.nozzleId
              }
              onChange={
                handleFilterChange
              }
            >
              <option value="">
                All Nozzles
              </option>

              {nozzleOptions.map(
                (nozzle) => (
                  <option
                    key={
                      nozzle.id
                    }
                    value={
                      nozzle.id
                    }
                  >
                    {
                      nozzle.name
                    }
                  </option>
                )
              )}
            </select>
          </div>

        </div>

      </div>

      {/* SUMMARY */}

      <div className="stats-grid">

        <div className="stat-card">
          <div className="stat-card-icon">
            <Fuel size={22} />
          </div>

          <div>
            <h4>
              Petrol Sold
            </h4>

            <h2>
              {formatNumber(
                petrolLitres
              )}{" "}
              L
            </h2>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-card-icon">
            <Fuel size={22} />
          </div>

          <div>
            <h4>
              Diesel Sold
            </h4>

            <h2>
              {formatNumber(
                dieselLitres
              )}{" "}
              L
            </h2>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-card-icon">
            <Receipt size={22} />
          </div>

          <div>
            <h4>
              Page Sales
            </h4>

            <h2>
              {formatCurrency(
                totals.amount
              )}
            </h2>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-card-icon">
            <Gauge size={22} />
          </div>

          <div>
            <h4>
              Total Readings
            </h4>

            <h2>
              {pagination.totalRecords}
            </h2>
          </div>
        </div>

      </div>

      {/* MACHINE-WISE FUEL SALES SUMMARY */}

      {machineSummaries.length > 0 && (
        <div className="content-panel">
          <div className="content-panel-header">
            <div>
              <h2>Machine-wise Summary</h2>
              <p>
                Fuel-wise sales totals on this page of filtered readings.
              </p>
            </div>
          </div>

          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Machine</th>
                  <th>MS Sales Amount</th>
                  <th>HS Sales Amount</th>
                  <th>Total Machine Sales</th>
                </tr>
              </thead>
              <tbody>
                {machineSummaries.map((summary) => {
                  return (
                    <tr key={summary.key}>
                      <td><strong>{summary.machineName}</strong></td>
                      <td>{formatCurrency(summary.msSales)}</td>
                      <td>{formatCurrency(summary.hsSales)}</td>
                      <td><strong>{formatCurrency(summary.totalSales)}</strong></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TABLE */}

      <div className="content-panel">

        <div className="content-panel-header">

          <div>
            <h2>
              Reading Records
            </h2>

            <p>
              Nozzle readings matching the current filters.
            </p>
          </div>

          {pagination.totalRecords > 0 && (
            <div
              style={{
                fontSize:
                  "13px",
                color:
                  "#64748b",
              }}
            >
              Showing{" "}
              <strong>{((pagination.page - 1) * pagination.limit) + 1}</strong>
              {"–"}
              <strong>
                {Math.min(
                  pagination.page * pagination.limit,
                  pagination.totalRecords
                )}
              </strong>{" "}
              of <strong>{pagination.totalRecords}</strong> readings
            </div>
          )}

        </div>

        <div className="table-container">

            <table>

              <thead>
                <tr>
                  <th>#</th>
                  <th>Date</th>
                  <th>Time (IST)</th>
                  <th>Machine Name</th>
                  <th>Nozzle Number</th>
                  <th>Fuel Type</th>
                  <th>Shift</th>
                  <th>Employee Name</th>
                  <th>Opening</th>
                  <th>Closing</th>
                  <th>Test (L)</th>
                  <th>Net Litres Sold</th>
                  <th>Fuel Rate</th>
                  <th>Sales Amount</th>
                  <th>Recorded By</th>
                  <th>Note</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>

                {loading ? (
                  <tr>
                    <td colSpan="17" className="empty-table">
                      <RefreshCw
                        size={16}
                        className="animate-spin"
                        style={{ verticalAlign: "middle", marginRight: "8px" }}
                      />
                      Loading reading history...
                    </td>
                  </tr>
                ) : loadError ? (
                  <tr>
                    <td colSpan="17" className="empty-table" role="alert">
                      {loadError}{" "}
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={handleRefresh}
                      >
                        Retry
                      </button>
                    </td>
                  </tr>
                ) : pagination.totalRecords === 0 ? (
                  <tr>
                    <td colSpan="17" className="empty-table">
                      No nozzle meter readings have been recorded.{" "}
                      <NavLink to="/nozzle/readings/add">
                        Add a reading
                      </NavLink>
                    </td>
                  </tr>
                ) : filteredReadings.length === 0 ? (
                  <tr>
                    <td colSpan="17" className="empty-table">
                      No readings match the selected filters.{" "}
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={clearFilters}
                      >
                        Clear Filters
                      </button>
                    </td>
                  </tr>
                ) : filteredReadings.map(
                  (
                    reading,
                    index
                  ) => (
                    <tr
                      key={
                        reading?._id ||
                        reading?.id ||
                        `reading-${index}`
                      }
                    >

                      <td>
                        {((pagination.page - 1) * pagination.limit) + index + 1}
                      </td>

                      <td>
                        {formatDate(
                          getReadingDate(
                            reading
                          )
                        )}
                      </td>

                      <td>
                        {formatReadingTime(reading)}
                      </td>

                      <td>
                        <strong>{getMachineName(reading)}</strong>
                      </td>

                      <td>
                        <strong>
                          {
                            getNozzleNumber(
                              reading
                            )
                          }
                        </strong>
                      </td>

                      <td>
                        <span
                          className={`fuel-badge ${
                            getFuelType(
                              reading
                            ) ===
                            "Petrol"
                              ? "petrol"
                              : "diesel"
                          }`}
                        >
                          {
                            getFuelType(reading) === "Petrol"
                              ? "MS (Petrol)"
                              : getFuelType(reading) === "Diesel"
                                ? "HS (Diesel)"
                                : "-"
                          }
                        </span>
                      </td>

                      <td>
                        <span
                          style={{
                            display:
                              "inline-flex",
                            alignItems:
                              "center",
                            padding:
                              "4px 9px",
                            borderRadius:
                              "999px",
                            background:
                              "#f1f5f9",
                            fontSize:
                              "12px",
                            fontWeight:
                              "600",
                            whiteSpace:
                              "nowrap",
                          }}
                        >
                          {
                            getShiftLabel(
                              reading
                            )
                          }
                        </span>
                      </td>

                      <td>
                        <strong>
                          {
                            getStaffName(
                              reading
                            )
                          }
                        </strong>
                      </td>

                      <td>
                        {formatNumber(
                          reading?.openingReading
                        )}
                      </td>

                      <td>
                        {formatNumber(
                          reading?.closingReading
                        )}
                      </td>

                      <td>
                        {formatNumber(
                          reading?.testLitres ?? 0
                        )}{" "}
                        L
                      </td>

                      <td>
                        <strong>
                          {formatNumber(
                            reading?.litresSold
                          )}{" "}
                          L
                        </strong>
                      </td>

                      <td>
                        {formatCurrency(reading?.pricePerLitre)}
                      </td>

                      <td>
                        <strong>
                          {formatCurrency(
                            reading?.totalAmount
                          )}
                        </strong>
                      </td>

                      <td>
                        {
                          getCreatedBy(
                            reading
                          )
                        }
                      </td>

                      <td>
                        {
                          reading?.note ||
                          "-"
                        }
                      </td>

                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="action-view"
                            onClick={() => setSelectedReading(reading)}
                            aria-label="View reading details"
                            title="View details"
                          >
                            <Eye size={16} />
                          </button>
                          {(reading?._id || reading?.id) && (
                            <NavLink
                              className="action-edit"
                              to={`/nozzle/readings/add?edit=${encodeURIComponent(
                                reading?._id || reading?.id
                              )}`}
                              aria-label="Edit reading"
                              title="Edit reading"
                            >
                              <Pencil size={16} />
                            </NavLink>
                          )}
                        </div>
                      </td>

                    </tr>
                  )
                )}

              </tbody>

            </table>

          </div>

        {!loading && !loadError && pagination.totalPages > 1 && (
          <div
            className="table-toolbar"
            style={{
              gap: "16px",
              flexWrap: "wrap",
            }}
          >
            <label>
              Rows per page{" "}
              <select
                value={pagination.limit}
                onChange={(event) => {
                  setPagination((previous) => ({
                    ...previous,
                    page: 1,
                    limit: Number(event.target.value),
                  }));
                }}
              >
                {[25, 50, 100].map((limit) => (
                  <option key={limit} value={limit}>
                    {limit}
                  </option>
                ))}
              </select>
            </label>

            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <button
                type="button"
                className="secondary-button"
                disabled={!pagination.hasPreviousPage || loading}
                onClick={() =>
                  setPagination((previous) => ({
                    ...previous,
                    page: previous.page - 1,
                  }))
                }
              >
                Previous
              </button>
              <span>
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                type="button"
                className="secondary-button"
                disabled={!pagination.hasNextPage || loading}
                onClick={() =>
                  setPagination((previous) => ({
                    ...previous,
                    page: previous.page + 1,
                  }))
                }
              >
                Next
              </button>
            </div>
          </div>
        )}

      </div>

      {selectedReading && (
        <div
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedReading(null);
            }
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            display: "grid",
            placeItems: "center",
            padding: "20px",
            background: "rgba(15, 23, 42, 0.55)",
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="reading-details-title"
            className="content-panel"
            style={{
              width: "min(620px, 100%)",
              maxHeight: "90vh",
              overflowY: "auto",
              padding: "20px",
            }}
          >
            <div className="content-panel-header">
              <h2 id="reading-details-title">Reading Details</h2>
              <button
                type="button"
                className="secondary-button"
                onClick={() => setSelectedReading(null)}
              >
                Close
              </button>
            </div>
            <dl className="reading-details-grid">
              {[
                ["Date", formatDate(getReadingDate(selectedReading))],
                ["Time (IST)", formatReadingTime(selectedReading)],
                ["Machine", getMachineName(selectedReading)],
                ["Nozzle", getNozzleNumber(selectedReading)],
                ["Fuel Type", getFuelType(selectedReading)],
                ["Opening Reading", `${formatNumber(selectedReading.openingReading)} L`],
                ["Closing Reading", `${formatNumber(selectedReading.closingReading)} L`],
                ["Test Litres", `${formatNumber(selectedReading.testLitres ?? 0)} L`],
                ["Net Selling Litres", `${formatNumber(selectedReading.litresSold)} L`],
                ["Fuel Rate", formatCurrency(selectedReading.pricePerLitre)],
                ["Sales Amount", formatCurrency(selectedReading.totalAmount)],
                ["Recorded By", getCreatedBy(selectedReading)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value || "-"}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      )}

    </div>
  );
};

export default ReadingHistory;