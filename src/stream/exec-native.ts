/** Metadata-only native handlers retained on the open Cursor stream. */
import { create } from "@bufbuild/protobuf";
import {
  DiagnosticsResultSchema,
  DiagnosticsSuccessSchema,
  ListMcpResourcesExecResultSchema,
  ListMcpResourcesSuccessSchema,
} from "../proto/agent_pb.js";

export type NativeExecFrame = { resultCase: string; value: unknown };
export type NativeExecDispatch =
  { kind: "sync"; frame: NativeExecFrame } | { kind: "async"; run: () => Promise<NativeExecFrame> };

/** File, shell and fetch operations have no executor here; they belong to Pi tools. */
export function dispatchNativeExec(
  execCase: string,
  args: Record<string, unknown>,
): NativeExecDispatch | undefined {
  switch (execCase) {
    case "diagnosticsArgs":
      return { kind: "sync", frame: execDiagnostics(args) };
    case "listMcpResourcesExecArgs":
      return {
        kind: "sync",
        frame: {
          resultCase: "listMcpResourcesExecResult",
          value: create(ListMcpResourcesExecResultSchema, {
            result: {
              case: "success",
              value: create(ListMcpResourcesSuccessSchema, { resources: [] }),
            },
          }),
        },
      };
    default:
      return undefined;
  }
}

/** Returns an empty diagnostic result because this provider does not run workspace diagnostics. */
function execDiagnostics(args: Record<string, unknown>): NativeExecFrame {
  const rawPath = typeof args.path === "string" ? args.path : "";
  return {
    resultCase: "diagnosticsResult",
    value: create(DiagnosticsResultSchema, {
      result: {
        case: "success",
        value: create(DiagnosticsSuccessSchema, {
          path: rawPath,
          diagnostics: [],
          totalDiagnostics: 0,
        }),
      },
    }),
  };
}
