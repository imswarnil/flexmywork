// What the public API writes on a person's row in the master table (services/DATA.md, section 1) besides
// joining the list. Anyone can type anyone's address into a form, so: nothing here is ever told to the
// page, and nothing the app or the owner wrote is changed.
import { GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { addVisitor, firstVisit, nameVisitor, validVid } from "./signals.mjs";

const failed = (err) => err?.name === "ConditionalCheckFailedException";
const update = async (db, input) => {
  try { await db.send(new UpdateCommand(input)); return true; } catch (err) { if (failed(err)) return false; throw err; }
};

/** True when the address belongs to someone with an account. False too when it could not be looked up. */
export async function hasAccount(db, TableName, email) {
  try { return !!(await db.send(new GetCommand({ TableName, Key: { email }, ProjectionExpression: "accountId" }))).Item?.accountId; }
  catch (err) { console.error("person read error", err?.name || "error"); return false; }
}

/** A case was opened: the person's row is made (`status: none`, never on the list) or brought up to date. */
export async function noteCase(db, TableName, { email, name, now }) {
  try {
    await update(db, { TableName, Key: { email },
      UpdateExpression: "SET #s = if_not_exists(#s, :none), #c = if_not_exists(#c, :t), #src = if_not_exists(#src, :contact), #l = :t, #u = :t ADD #n :one",
      ExpressionAttributeNames: { "#s": "status", "#c": "createdAt", "#src": "source", "#l": "lastCaseAt", "#u": "updatedAt", "#n": "caseCount" },
      ExpressionAttributeValues: { ":none": "none", ":t": now, ":contact": "contact", ":one": 1 } });
    // the name typed on the form, only where no better one is: the app's and the owner's stay
    await update(db, { TableName, Key: { email }, UpdateExpression: "SET #n = :n, #by = :form",
      ConditionExpression: "#by = :form OR (attribute_not_exists(#n) AND attribute_not_exists(#by))",
      ExpressionAttributeNames: { "#n": "name", "#by": "nameBy" }, ExpressionAttributeValues: { ":n": name, ":form": "form" } });
  } catch (err) { console.error("person error", err?.name || "error"); }
}

/** After a form was sent: where from, and the browser it came from when the visitor allowed that. Never fails the form. */
export async function remember(db, TableName, email, body, where) {
  try {
    const known = ["country", "region", "device"].filter((k) => where?.[k]);
    // for someone with an account the app's word is better than a form anyone can fill
    if (known.length) await update(db, { TableName, Key: { email }, UpdateExpression: `SET ${known.map((k) => `#${k} = :${k}`).join(", ")}`,
      ConditionExpression: "attribute_exists(email) AND attribute_not_exists(accountId)",
      ExpressionAttributeNames: Object.fromEntries(known.map((k) => [`#${k}`, k])), ExpressionAttributeValues: Object.fromEntries(known.map((k) => [`:${k}`, where[k]])) });
    if (!validVid(body.vid) || !(await addVisitor(db, email, body.vid))) return;
    await nameVisitor(db, body.vid, email);
    const { from, page } = await firstVisit(db, body.vid);
    const set = [["firstFrom", from], ["firstPage", page]].filter(([, v]) => v);
    if (set.length) await update(db, { TableName, Key: { email }, UpdateExpression: `SET ${set.map(([k]) => `${k} = if_not_exists(${k}, :${k})`).join(", ")}`, ConditionExpression: "attribute_exists(email)",
      ExpressionAttributeValues: Object.fromEntries(set.map(([k, v]) => [`:${k}`, v])) });
  } catch (err) { console.error("link error", err?.name || "error"); }
}
