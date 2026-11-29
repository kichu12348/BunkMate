import { createFileRoute } from "@tanstack/react-router";
import { Alerts } from "../screens/Alerts";
export const Route = createFileRoute("/alerts")({ component: Alerts });
