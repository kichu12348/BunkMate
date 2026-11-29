import { createFileRoute } from "@tanstack/react-router";
import { Surveys } from "../screens/Surveys";
export const Route = createFileRoute("/surveys")({ component: Surveys });
