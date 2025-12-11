'use client'

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import ENSProfile from "./components/ens-profile";

function ENSProfileWrapper() {
  const searchParams = useSearchParams();
  const ensName = searchParams.get('ens') || '';

  return <ENSProfile initialENS={ensName} />;
}

export default function Home() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <ENSProfileWrapper />
    </Suspense>
  );
}
