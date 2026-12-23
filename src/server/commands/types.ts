import type { Data, Entity, Kind } from "../../domain/models.ts";
export type RecordChange = { kind: Kind; value?: Entity; id?: string; remove?: boolean };
export type ChangePlan = { changes: RecordChange[]; settings?: Data["settings"] };
// Existing API boundary validates individual fields in the selected command.
export type ChangeBody = { action: string; [key: string]: any };
