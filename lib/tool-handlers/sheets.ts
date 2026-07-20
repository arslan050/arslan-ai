import { google } from "googleapis";
import { supabaseAdmin } from "../supabase";
import { decryptToken } from "../crypto";

async function getSheetsClient(ownerId: string) {
  const db = supabaseAdmin();
  const { data } = await db.from("integrations").select("*").eq("owner_id", ownerId).eq("provider", "google").eq("status", "connected").single();
  if (!data?.encrypted_tokens) {
    throw new Error("Google Sheets isn't connected yet. Go to Settings → Integrations → Google and sign in.");
  }
  const oauth2 = new google.auth.OAuth2(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET, process.env.GOOGLE_REDIRECT_URI);
  oauth2.setCredentials({ refresh_token: decryptToken(data.encrypted_tokens) });
  return google.sheets({ version: "v4", auth: oauth2 });
}

export async function read_sheet(ownerId: string, input: { sheet_id: string; range: string }) {
  try {
    const sheets = await getSheetsClient(ownerId);
    const res = await sheets.spreadsheets.values.get({ spreadsheetId: input.sheet_id, range: input.range });
    return { success: true, values: res.data.values ?? [] };
  } catch (e: any) { return { success: false, error: e.message }; }
}

export async function append_sheet_row(ownerId: string, input: { sheet_id: string; tab?: string; values: unknown[] }) {
  try {
    const sheets = await getSheetsClient(ownerId);
    const range = input.tab ? `${input.tab}!A1` : "A1";
    const res = await sheets.spreadsheets.values.append({
      spreadsheetId: input.sheet_id, range, valueInputOption: "USER_ENTERED", requestBody: { values: [input.values] },
    });
    const db = supabaseAdmin();
    await db.from("sheet_sync_log").insert({ owner_id: ownerId, spreadsheet_id: input.sheet_id, sheet_name: input.tab, action: "append", new_value: input.values });
    return { success: true, updated_range: res.data.updates?.updatedRange };
  } catch (e: any) { return { success: false, error: e.message }; }
}

export async function update_sheet_cells(ownerId: string, input: { sheet_id: string; range: string; values: unknown[] }) {
  try {
    const sheets = await getSheetsClient(ownerId);
    const before = await sheets.spreadsheets.values.get({ spreadsheetId: input.sheet_id, range: input.range }).catch(() => null);
    const res = await sheets.spreadsheets.values.update({
      spreadsheetId: input.sheet_id, range: input.range, valueInputOption: "USER_ENTERED", requestBody: { values: [input.values] },
    });
    const db = supabaseAdmin();
    await db.from("sheet_sync_log").insert({
      owner_id: ownerId, spreadsheet_id: input.sheet_id, range: input.range, action: "update",
      old_value: before?.data.values ?? null, new_value: input.values,
    });
    return { success: true, updated_range: res.data.updatedRange };
  } catch (e: any) { return { success: false, error: e.message }; }
}
