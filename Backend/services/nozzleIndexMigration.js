const sameKeys = (left = {}, right = {}) =>
  JSON.stringify(Object.entries(left)) ===
  JSON.stringify(Object.entries(right));

const isMachineScopedIndex = (index, keys) => {
  const expectedPartialFilter = {
    machineId: {
      $type: "objectId",
    },
  };
  const partialFilterMatches =
    index.partialFilterExpression === undefined ||
    JSON.stringify(index.partialFilterExpression) ===
      JSON.stringify(expectedPartialFilter);

  return (
    index.unique === true &&
    index.sparse !== true &&
    sameKeys(index.key, keys) &&
    partialFilterMatches
  );
};

const isLegacyPumpWideIndex = (index) => {
  const keys = index.key || {};
  return (
    index.unique === true &&
    Object.keys(keys).length === 2 &&
    keys.pumpId === 1 &&
    keys.nozzleNumber === 1
  );
};

export const listNozzleIndexes = async (collection) => {
  try {
    return await collection.indexes();
  } catch (error) {
    if (
      error?.code === 26 ||
      error?.codeName === "NamespaceNotFound"
    ) {
      return [];
    }

    throw error;
  }
};

export const reconcileNozzleIndexes = async (
  collection,
  machineScopedIndex
) => {
  const [keys, options] = machineScopedIndex;
  const indexesBefore = await listNozzleIndexes(collection);
  const indexes = indexesBefore;
  const sameKeyIndexes = indexes.filter((index) =>
    sameKeys(index.key, keys)
  );
  const conflictingName = indexes.find(
    (index) =>
      index.name === options.name &&
      !isMachineScopedIndex(index, keys)
  );
  if (conflictingName) {
    throw new Error(
      `Index name "${options.name}" is already used by an incompatible index. Review it before rerunning the migration.`
    );
  }

  const existingMachineIndex = sameKeyIndexes.find((index) =>
    isMachineScopedIndex(index, keys)
  );

  if (!existingMachineIndex && sameKeyIndexes.length > 0) {
    throw new Error(
      "A machine-scoped nozzle index exists with incompatible options. Review it before rerunning the migration."
    );
  }

  let created = false;
  if (!existingMachineIndex) {
    await collection.createIndex(keys, options);
    created = true;
  }

  const indexesAfterCreate = await listNozzleIndexes(collection);
  const verifiedIndex = indexesAfterCreate.find((index) =>
    isMachineScopedIndex(index, keys)
  );
  if (!verifiedIndex) {
    throw new Error(
      "The machine-scoped nozzle index could not be verified after creation."
    );
  }

  const obsoleteIndexes =
    indexesAfterCreate.filter(isLegacyPumpWideIndex);
  for (const index of obsoleteIndexes) {
    await collection.dropIndex(index.name);
  }

  const indexesAfter = await listNozzleIndexes(collection);

  return {
    created,
    dropped: obsoleteIndexes.map((index) => index.name),
    indexName: verifiedIndex.name,
    indexesBefore,
    indexesAfter,
  };
};
