import { createFileRoute } from "@tanstack/react-router";
import { KtuResults } from "../screens/KtuResults";
export const Route = createFileRoute("/ktu")({ component: KtuResults });
