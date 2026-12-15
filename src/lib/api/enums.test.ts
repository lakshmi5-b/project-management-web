import { describe, expect, it } from "vitest";
import { ApprovalStatus, DocumentCategory, Priority, WorkItemStatus, WorkItemType } from "./enums";

// These numbers must match the backend enums: request bodies carry numbers, not names.
describe("backend enum mapping", () => {
  it("converts names to the numbers the API expects", () => {
    expect(WorkItemType.toNum("Epic")).toBe(1);
    expect(WorkItemType.toNum("SubTask")).toBe(6);
    expect(WorkItemStatus.toNum("ReOpened")).toBe(7);
    expect(Priority.toNum("Critical")).toBe(4);
    expect(ApprovalStatus.toNum("Returned")).toBe(4);
    expect(DocumentCategory.toNum("Attachment")).toBe(7);
  });

  it("labels values for display and passes unknown names through", () => {
    expect(WorkItemType.label("UserStory")).toBe("Story");
    expect(WorkItemStatus.label("InProgress")).toBe("In progress");
    expect(WorkItemStatus.label("New")).toBe("To do");
    expect(WorkItemStatus.label("Completed")).toBe("Done");
    expect(WorkItemStatus.label("SomethingNew")).toBe("SomethingNew");
    expect(WorkItemStatus.label(null)).toBe("");
  });

  it("builds select options in declaration order", () => {
    expect(Priority.options.map((o) => o.value)).toEqual(["Low", "Medium", "High", "Critical"]);
  });
});
