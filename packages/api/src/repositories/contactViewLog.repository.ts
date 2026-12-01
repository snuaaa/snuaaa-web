import { database, type Executor } from '../db/client';
import { contactViewLog } from '../db/schema';

/** Records that the viewer was shown the member's contact details. */
export async function insert(
  viewerId: number,
  userId: number,
  executor: Executor = database,
) {
  await executor
    .insert(contactViewLog)
    .values({ viewer_id: viewerId, user_id: userId });
}
