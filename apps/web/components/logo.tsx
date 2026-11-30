"use client";

import Link from "next/link";
import Image from "next/image";
import { useDictionary } from "@/components/i18n-provider";

export function Logo() {
  const dict = useDictionary();
  return (
    <Link
      href="/"
      className="group flex shrink-0 items-center"
      aria-label={dict.logo.homeAria}
    >
      <Image
        src="/images/mentari_logo_navbar_spaced.png"
        alt={dict.logo.homeAria}
        width={720}
        height={266}
        priority
        className="h-11 w-auto transition group-hover:scale-[1.03] sm:h-12"
      />
    </Link>
  );
}