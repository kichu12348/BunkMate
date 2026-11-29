import { useState } from "react";
import { useApp } from "../../client/app-state";
import { useResource } from "../../client/use-resource";
import { cx } from "../../components/functions/cx";
import { Icon, IconButton, Sheet, StateView, ui } from "../../components/Ui";
import { SurveyCard } from "./components/SurveyCard";
import {
  filters,
  relativeDate,
  statusOf,
  type Filter,
  type SurveySummary,
} from "./functions/surveyList";
import styles from "./Surveys.module.css";

/** Survey listing and status filter screen. */
export function Surveys() {
  const { offline } = useApp();
  const { data, error, loading, retry } =
    useResource<SurveySummary[]>("surveys");
  const [filter, setFilter] = useState<Filter>("all");
  const [upcoming, setUpcoming] = useState<SurveySummary>();
  const now = Date.now();
  const all = data ?? [];
  const pending = all.filter((survey) =>
    ["Upcoming", "Active"].includes(statusOf(survey, now)),
  );
  const expired = all.filter((survey) => statusOf(survey, now) === "Expired");
  const byFilter = { all, pending, expired };
  const selected = byFilter[filter];

  return (
    <main>
      <header className={cx(styles.header, ui.spread)}>
        <div>
          <h1>Surveys</h1>
          {data && (
            <p>
              {selected.length} {selected.length === 1 ? "survey" : "surveys"}
            </p>
          )}
        </div>
        {data && (
          <IconButton
            className={styles.headerAction}
            disabled={offline || loading}
            onClick={retry}
            aria-label="Refresh surveys"
          >
            <Icon name="refresh-outline" />
          </IconButton>
        )}
      </header>
      {error ? (
        <StateView
          role="alert"
          icon="alert-circle-outline"
          iconSize={48}
          tone="danger"
          title="Error Loading Surveys"
          description={error}
          actionLabel="Retry"
          onAction={retry}
        />
      ) : (
        <>
          <div className={styles.filters} aria-label="Survey status">
            {Object.entries(filters).map(([key, label]) => (
              <button
                type="button"
                key={key}
                aria-pressed={key === filter}
                onClick={() => setFilter(key as Filter)}
              >
                <strong>{byFilter[key as Filter].length}</strong>
                {label}
              </button>
            ))}
          </div>
          {loading ? (
            <StateView role="status" loading description="Loading surveys…" />
          ) : selected.length ? (
            <div className={styles.cards}>
              {selected.map((survey) => (
                <SurveyCard
                  key={survey.id}
                  survey={survey}
                  now={now}
                  preview={() => setUpcoming(survey)}
                />
              ))}
            </div>
          ) : (
            <StateView
              icon="document-text-outline"
              iconSize={56}
              title="No Surveys Found"
              description={
                filter === "all"
                  ? "There are no surveys available at the moment."
                  : "No surveys"
              }
            />
          )}
        </>
      )}
      {upcoming && (
        <Sheet
          title="Survey Not Available"
          close={() => setUpcoming(undefined)}
        >
          <p className={ui.muted}>
            This survey will be available {relativeDate(upcoming.start_at, now)}
            .
          </p>
        </Sheet>
      )}
    </main>
  );
}
