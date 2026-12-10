import { createFileRoute } from '@tanstack/react-router';
import SignUpChoice from '../../../pages/SignUpChoice';

export const Route = createFileRoute('/auth/signup/')({
  component: SignUpChoice,
});
