import { createFileRoute } from "@tanstack/react-router";
import { ExamSeating } from "../screens/ExamSeating";

export const Route = createFileRoute("/seats")({ component: ExamSeating });
