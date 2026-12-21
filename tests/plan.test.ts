import { describe, expect, it } from "vitest";
import { checkPlan, defaultPlan, freeHours, planDays } from "../src/lib/domain/plan";
import { addDays, clock, hoursText, isoDate, rangeText } from "../src/lib/time";

describe("the plan's period", () => {
  it("refuses a period that isn't real dates, or runs backwards", () => {
    const p = defaultPlan("2027-03-01");
    expect(checkPlan({ ...p, first: "" })).toEqual({ error: "The first day needs a date" });
    expect(checkPlan({ ...p, last: "2027-02-30" })).toEqual({ error: "The last day needs a date" });
    expect(checkPlan({ ...p, last: "2027-02-28" })).toEqual({ error: "The last day can't come before the first" });
    expect(checkPlan({ ...p, last: "2028-03-02" })).toEqual({ error: "A chapter is a year at most" });
  });

  it("refuses hours outside the day, and snaps them to quarter hours", () => {
    const p = defaultPlan("2027-03-01");
    expect(checkPlan({ ...p, wake: NaN })).toEqual({ error: "Wake needs an hour" });
    expect(checkPlan({ ...p, bed: 25 })).toEqual({ error: "Bed is an hour from 0 to 24" });
    expect(checkPlan({ ...p, wake: 23, bed: 22 })).toEqual({ error: "Bed comes after waking" });
    expect(checkPlan({ ...p, eating: -1 })).toEqual({ error: "Eating is 0 hours or more" });
    expect(checkPlan({ ...p, eating: 20 })).toEqual({ error: "Eating takes more than the waking day" });
    expect(checkPlan({ ...p, wake: 7.3, eating: 2.4 })).toEqual({ plan: { ...p, wake: 7.25, eating: 2.5 } });
  });

  it("lists its days, month ends included", () => {
    expect(planDays({ ...defaultPlan("2027-02-27"), last: "2027-03-02" })).toEqual(["2027-02-27", "2027-02-28", "2027-03-01", "2027-03-02"]);
  });

  it("counts free hours", () => {
    expect(freeHours({ ...defaultPlan("2027-03-01"), eating: 2.5 })).toBe(150);
  });
});

describe("time", () => {
  it("writes times on a 24-hour clock", () => {
    expect(clock(8)).toBe("08:00");
    expect(clock(14.25)).toBe("14:15");
    expect(clock(24)).toBe("24:00");
    expect(hoursText(2.5)).toBe("2.5 h");
    expect(hoursText(3)).toBe("3 h");
  });

  it("names a range of days the way a person says it", () => {
    expect(rangeText("2026-12-17", "2026-12-28")).toBe("17 – 28 December 2026");
    expect(rangeText("2026-12-28", "2027-01-03")).toBe("28 December 2026 – 3 January 2027");
    expect(rangeText("2027-01-28", "2027-02-03")).toBe("28 January – 3 February 2027");
    expect(rangeText("2027-01-05", "2027-01-05")).toBe("5 January 2027");
  });

  it("writes local dates and adds days across months", () => {
    expect(isoDate(new Date(2027, 0, 31))).toBe("2027-01-31");
    expect(addDays("2027-01-31", 1)).toBe("2027-02-01");
  });
});
