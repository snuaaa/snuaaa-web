import { createFileRoute } from '@tanstack/react-router';
import SignUpMember from '../../../pages/SignUpMember';

export const Route = createFileRoute('/auth/signup/member')({
  component: SignUpMember,
});
