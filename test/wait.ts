import pWaitFor from "p-wait-for";

/** Repeats a read until it yields a value, and returns that value. */
export async function eventually<Value>(
  what: string,
  read: () => Promise<Value | undefined>,
  timeout = 10_000,
): Promise<Value> {
  let lastError: unknown;
  const attempt = async () => {
    try {
      const value = await read();
      return value !== undefined && pWaitFor.resolveWith(value);
    } catch (error) {
      lastError = error;
      return false;
    }
  };
  return await pWaitFor(attempt, { interval: 50, timeout }).catch((error: unknown) => {
    throw new Error(`Timed out waiting for ${what}`, { cause: lastError ?? error });
  });
}
