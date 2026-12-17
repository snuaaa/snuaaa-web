import { Link } from '@tanstack/react-router';
import SantaHat from '~/components/Christmas/SantaHat';
import logo from '~/assets/img/logo_white.png';

/** Club logo and name, linking home. Sits on the navy header. */
export default function BrandMark() {
  return (
    <Link
      to="/"
      className="flex shrink-0 items-center gap-2.5 text-fg-on-brand"
      aria-label="서울대 아마추어 천문회 홈"
    >
      <span className="relative shrink-0">
        <img src={logo} alt="" className="size-8" />
        <SantaHat className="-top-2.5 -right-2 w-5 rotate-[18deg]" />
      </span>
      <span className="text-base font-semibold tracking-[-0.2px]">
        서울대 아마추어 천문회
      </span>
    </Link>
  );
}
