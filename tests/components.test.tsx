import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { ReferenceLibrary } from "@/components/reference/reference-library";
import { MissionIndex } from "@/components/missions/mission-index";
import { InterviewMode } from "@/components/interview/interview-mode";
import { commandReference } from "@/lib/content/commands";
import { useLearning } from "@/lib/store/learning-store";

beforeEach(() => {
  useLearning.setState({
    completedLessons: [],
    lessonAnswers: {},
    completedScenarios: [],
    solvedChallenges: [],
    challengeSolutions: {},
    interviewResults: [],
    bookmarks: [],
  });
});

afterEach(() => {
  cleanup();
});

describe("reference library", () => {
  it("filters commands and persists bookmarks", () => {
    render(<ReferenceLibrary />);

    expect(screen.getByText(`${commandReference.length} results`)).toBeInTheDocument();

    fireEvent.change(screen.getByRole("searchbox", { name: "Search" }), {
      target: { value: "rebase" },
    });

    expect(screen.getByRole("heading", { name: "git rebase" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "git commit" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Bookmark git rebase" }));

    expect(useLearning.getState().bookmarks).toContain("reference:git rebase");
    expect(screen.getByRole("button", { name: "Remove git rebase bookmark" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});

describe("mission index", () => {
  it("renders both arenas and filters by search text", () => {
    render(<MissionIndex kind="challenge" />);

    expect(screen.getByRole("heading", { name: "Challenge arena" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Fresh repository, first commit" })).toBeInTheDocument();

    fireEvent.change(screen.getByRole("textbox", { name: "Search missions" }), {
      target: { value: "anchor" },
    });

    expect(screen.getByRole("heading", { name: "Rescue with a branch, not a reset" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Fresh repository, first commit" })).not.toBeInTheDocument();
  });
});

describe("interview mode", () => {
  it("runs a full session and records exactly one result", () => {
    render(<InterviewMode />);

    fireEvent.click(screen.getByRole("button", { name: /Start 8-question session/i }));
    expect(screen.getByRole("heading", { name: "Question 1 of 8" })).toBeInTheDocument();

    for (let index = 0; index < 8; index += 1) {
      const group = screen.getByRole("group", { name: "Choose one answer" });
      fireEvent.click(within(group).getAllByRole("button")[0]);
      const next = screen.getByRole("button", {
        name: index === 7 ? /Finish & review/i : /Next question/i,
      });
      fireEvent.click(next);
    }

    expect(screen.getByRole("heading", { name: "Interview results" })).toBeInTheDocument();
    expect(useLearning.getState().interviewResults).toHaveLength(1);
    expect(useLearning.getState().interviewResults[0]?.total).toBe(8);
  });
});
