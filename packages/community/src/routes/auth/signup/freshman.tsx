import { createFileRoute } from '@tanstack/react-router';
import SignUpFreshman from '../../../pages/SignUpFreshman';

export const Route = createFileRoute('/auth/signup/freshman')({
  component: SignUpFreshman,
});
