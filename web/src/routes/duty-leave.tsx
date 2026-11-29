import { createFileRoute } from "@tanstack/react-router";
import { DutyLeaves } from "../screens/DutyLeave";
export const Route = createFileRoute("/duty-leave")({ component: DutyLeaves });
