import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { UNIQUE_PROBLEM_IDS } from "@/data/problems";

describe("DSA pet problem catalog migration parity", () => {
  it("seeds the exact UNIQUE_PROBLEM_IDS catalog in 20261220000000_create_dsa_pet.sql", () => {
    const migrationPath = path.resolve(
      process.cwd(),
      "supabase/migrations/20261220000000_create_dsa_pet.sql",
    );
    const sql = fs.readFileSync(migrationPath, "utf8");
    const match =
      /insert into public\.dsa_problem_catalog \(problem_id\)\s+values\s+([\s\S]*?)\s+on conflict \(problem_id\) do nothing;/i.exec(
        sql,
      );
    expect(match, "Expected dsa_problem_catalog seed block in migration").not.toBeNull();

    const seededIds = Array.from(match![1].matchAll(/\('((?:''|[^'])*)'\)/g), (m) =>
      m[1].replaceAll("''", "'"),
    ).sort();
    const appIds = Array.from(new Set(UNIQUE_PROBLEM_IDS)).sort();

    expect(seededIds).toEqual(appIds);
  });

  it("removes caller-supplied problem IDs from sync_user_pet_state", () => {
    const migrationPath = path.resolve(
      process.cwd(),
      "supabase/migrations/20261220000000_create_dsa_pet.sql",
    );
    const sql = fs.readFileSync(migrationPath, "utf8");
    expect(sql).toMatch(
      /create function public\.sync_user_pet_state\(\s*p_expected_user_id uuid\s*\)/i,
    );
    expect(sql).toMatch(/inner join public\.dsa_problem_catalog as c/i);
    expect(sql).not.toMatch(/p_valid_problem_ids/i);
  });
});
