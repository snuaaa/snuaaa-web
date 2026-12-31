import { createFileRoute } from '@tanstack/react-router';
import {
  isClubNumberFilter,
  KEYWORD_MAX_LENGTH,
} from '../../components/Admin/memberFilter';
import { USER_GRADES } from '../../components/Layout/constants';
import UserManagement, {
  SortOrder,
  UserManagementSearch,
  UserSort,
} from '../../pages/UserManagement';

const SORTS: UserSort[] = [
  'id',
  'nickname',
  'aaa_no',
  'grade',
  'created_at',
  'login_at',
];
const ORDERS: SortOrder[] = ['ASC', 'DESC'];

export const Route = createFileRoute('/admin/user')({
  validateSearch: (search: Record<string, unknown>): UserManagementSearch => ({
    page: Number(search.page) > 1 ? Number(search.page) : undefined,
    sort: SORTS.find((sort) => sort === search.sort),
    order: ORDERS.find((order) => order === search.order),
    // A keyword typed into the address bar as digits is read as a number.
    q:
      String(search.q ?? '')
        .trim()
        .slice(0, KEYWORD_MAX_LENGTH) || undefined,
    grade: USER_GRADES.find((grade) => grade === search.grade),
    club_no: isClubNumberFilter(search.club_no) ? search.club_no : undefined,
  }),
  component: UserManagement,
});
