import { database, type Executor } from '../db/client';
import { contactViewLog } from '../db/schema';

/** Records that `viewedBy` read the mobile number of `userId`. */
export async function insert(
  view: { user_id: number; viewed_by: number },
  executor: Executor = database,
) {
  await executor.insert(contactViewLog).values(view);
}
