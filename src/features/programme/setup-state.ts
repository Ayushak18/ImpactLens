import type { DashboardData } from "@/features/analytics/components/analysis-dashboard";

export type SetupState =
  | { status: "editing"; sample: boolean; error?: string }
  | { status: "analysing"; sample: boolean }
  | { status: "dashboard"; data: DashboardData };

type Action =
  | { type: "toggleSample" }
  | { type: "clearError" }
  | { type: "submit" }
  | { type: "failed"; message: string }
  | { type: "completed"; data: Omit<DashboardData, "sample" | "ai"> }
  | { type: "insights"; ai: DashboardData["ai"] }
  | { type: "edit" };

export const initialSetup: SetupState = { status: "editing", sample: false };

export function setupReducer(state: SetupState, action: Action): SetupState {
  switch (state.status) {
    case "editing":
      if (action.type === "toggleSample") return { status: "editing", sample: !state.sample };
      if (action.type === "clearError" && state.error) return { status: "editing", sample: state.sample };
      if (action.type === "submit") return { status: "analysing", sample: state.sample };
      return state;
    case "analysing":
      if (action.type === "failed") {
        return { status: "editing", sample: state.sample, error: action.message };
      }
      if (action.type === "completed") {
        return { status: "dashboard", data: { ...action.data, sample: state.sample, ai: { status: "loading" } } };
      }
      return state;
    case "dashboard":
      if (action.type === "insights") {
        return { ...state, data: { ...state.data, ai: action.ai } };
      }
      return action.type === "edit" ? { status: "editing", sample: state.data.sample } : state;
  }
}
