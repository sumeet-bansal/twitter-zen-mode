import { connect, type Socket } from "node:net";
import * as z from "zod/mini";
import { eventually } from "./wait";

const Failure = z.object({ error: z.string(), message: z.string() });
const Reply = z.tuple([z.literal(1), z.number(), z.nullable(Failure), z.unknown()]);
const Value = z.object({ value: z.unknown() });
const Outcome = z.object({ value: z.optional(z.unknown()), error: z.optional(z.string()) });

export enum Context {
  /** The browser's own windows and modules. */
  Browser = "chrome",
  Page = "content",
}

/** A typed client for Marionette, Firefox's built-in automation protocol. */
export class Marionette {
  readonly #socket: Socket;
  readonly #waiting = new Map<number, (reply: z.infer<typeof Reply>) => void>();
  #received = Buffer.alloc(0);
  #lastId = 0;

  private constructor(socket: Socket, greeted: () => void) {
    this.#socket = socket;
    socket.on("error", () => undefined);
    socket.on("data", (data: Buffer) => {
      this.#received = Buffer.concat([this.#received, data]);
      for (const message of this.#completeMessages()) {
        if (Array.isArray(message)) this.#settle(Reply.parse(message));
        else greeted();
      }
    });
  }

  static async connect(port: number): Promise<Marionette> {
    const socket = await eventually(
      "the browser to accept connections",
      () =>
        new Promise<Socket>((opened, failed) => {
          const attempt = connect(port, "127.0.0.1", () => opened(attempt));
          attempt.on("error", failed);
        }),
    );
    const client = await new Promise<Marionette>((ready) => {
      const created: Marionette = new Marionette(socket, () => ready(created));
    });
    await client.send("WebDriver:NewSession", { capabilities: { alwaysMatch: {} } });
    await client.send("WebDriver:SetTimeouts", { script: 30_000 });
    return client;
  }

  async send(command: string, params: object = {}): Promise<unknown> {
    this.#lastId += 1;
    const id = this.#lastId;
    const message = JSON.stringify([0, id, command, params]);
    return await new Promise((resolve, reject) => {
      this.#waiting.set(id, ([, , failure, result]) => {
        if (failure) reject(new Error(`${command}: ${failure.error}: ${failure.message}`));
        else resolve(result);
      });
      this.#socket.write(`${Buffer.byteLength(message)}:${message}`);
    });
  }

  /** Runs an async function body in the browser or in the page in front. */
  async run<Result>(
    context: Context,
    body: string,
    result: z.ZodMiniType<Result>,
    ...args: readonly string[]
  ): Promise<Result> {
    await this.send("Marionette:SetContext", { value: context });
    const script = `const done = arguments[arguments.length - 1];
      (async (...args) => { ${body} })(...[...arguments].slice(0, -1)).then(
        (value) => done({ value }), (error) => done({ error: String(error) }));`;
    const reply = await this.send("WebDriver:ExecuteAsyncScript", {
      script,
      args,
      newSandbox: true,
    });
    const { value, error } = Outcome.parse(Value.parse(reply).value);
    if (error !== undefined) throw new Error(error);
    return result.parse(value);
  }

  disconnect(): void {
    this.#socket.destroy();
  }

  #settle(reply: z.infer<typeof Reply>): void {
    this.#waiting.get(reply[1])?.(reply);
    this.#waiting.delete(reply[1]);
  }

  /** Messages are `<byte length>:<JSON>`; a partial one stays buffered. */
  #completeMessages(): readonly unknown[] {
    const colon = this.#received.indexOf(":");
    if (colon === -1) return [];
    const end = colon + 1 + Number(this.#received.subarray(0, colon).toString());
    if (this.#received.length < end) return [];
    const message: unknown = JSON.parse(this.#received.subarray(colon + 1, end).toString());
    this.#received = this.#received.subarray(end);
    return [message, ...this.#completeMessages()];
  }
}
