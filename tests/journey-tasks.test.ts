import { describe, expect, it } from "vitest";

import { JOURNEY_MEETINGS, meetingMove, meetingTask } from "@/modules/marketing/lib/journey-tasks";

const session = JOURNEY_MEETINGS.find((m) => m.step === "prise-en-main")!;
const bilan = JOURNEY_MEETINGS.find((m) => m.step === "bilan")!;

describe("rendez-vous de la phase de test en tâche", () => {
  it("pas de créneau réservé, pas de tâche", () => {
    expect(meetingTask({ id: 1 }, session)).toBeNull();
    expect(meetingTask({ id: 1, sessionAt: "2026-10-12T08:00:00.000Z" }, bilan)).toBeNull();
  });

  it("la tâche porte la date du créneau et sa modalité", () => {
    const t = meetingTask(
      { id: 1, sessionAt: "2026-10-12T08:00:00.000Z", sessionMode: "sur-place", sessionLocation: "12 rue des Lilas" },
      session,
    )!;
    expect(t.dueDate).toBe("2026-10-12T08:00:00.000Z");
    expect(t.content).toContain("sur site — 12 rue des Lilas");
    expect(t.done).toBe(false);
  });

  it("le bilan prend son propre créneau et son propre lien", () => {
    const t = meetingTask(
      { id: 1, sessionAt: "2026-10-12T08:00:00.000Z", reviewAt: "2026-11-10T13:00:00.000Z", sessionMode: "visio", reviewLink: "https://meet" },
      bilan,
    )!;
    expect(t.dueDate).toBe("2026-11-10T13:00:00.000Z");
    expect(t.content).toContain("en visio (lien fourni)");
  });

  it("la coche suit l'étape « réalisée », pas la réservation", () => {
    const run = {
      id: 1,
      sessionAt: "2026-10-12T08:00:00.000Z",
      steps: [
        { key: "rdv-prise-en-main", state: "fait" },
        { key: "prise-en-main", state: "a-faire" },
      ],
    };
    expect(meetingTask(run, session)!.done).toBe(false);
    run.steps[1].state = "fait";
    expect(meetingTask(run, session)!.done).toBe(true);
  });
});

describe("déplacer la tâche d'un rendez-vous", () => {
  const task = { journeyRun: 16, journeyStep: "bilan", dueDate: "2026-11-27T08:00:00.000Z" };
  it("déplace le bilan ou la prise en main de la phase de test", () => {
    expect(meetingMove(task, { dueDate: "2026-12-01T08:00:00.000Z" })).toEqual({ runId: 16, field: "reviewAt", at: "2026-12-01T08:00:00.000Z" });
    expect(meetingMove({ ...task, journeyStep: "prise-en-main", journeyRun: { id: 4 } }, { dueDate: "2026-11-30T09:00:00Z" })).toEqual({ runId: 4, field: "sessionAt", at: "2026-11-30T09:00:00.000Z" });
  });
  it("rien sans changement de date, sans date, ou pour une tâche ordinaire", () => {
    expect(meetingMove(task, { dueDate: "2026-11-27T08:00:00Z" })).toBeNull();
    expect(meetingMove(task, { dueDate: null })).toBeNull();
    expect(meetingMove(task, {})).toBeNull();
    expect(meetingMove({ dueDate: task.dueDate }, { dueDate: "2026-12-01T08:00:00Z" })).toBeNull();
  });
});
