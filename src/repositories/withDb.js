import dbRepository from "./dbRepository.js";

export function withDb(operation) {
  return new Promise((resolve, reject) => {
    let blocked = false;
    const request = dbRepository.open();
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error("Database is busy"));
    };
    request.onsuccess = async () => {
      const db = request.result;
      try {
        if (!blocked) resolve(await operation(db));
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

