export interface UsersSearchType {
  sort?: string;
  order?: string;
  limit?: number;
  offset?: number;
  /** Text in the name, nickname, login id or club number. */
  q?: string;
  grade?: number;
  /** The two digits of the club number's year, e.g. `26` for 26AAA-001. */
  generation?: string;
  /** Only members with (true) or without (false) a club number. */
  hasAaaNo?: boolean;
}
