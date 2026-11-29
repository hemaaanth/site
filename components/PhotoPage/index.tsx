import Head from 'next/head'
import type { ReactNode } from 'react'

import { Main } from '../Layouts'

export default function PhotoPage({ title = 'Photos', gallery, children }: { title?: string; gallery?: boolean; children: ReactNode }) {
  return (
    <>
      <Head>
        <title>{title}</title>
        <meta name="robots" content="noindex, nofollow, noarchive" />
      </Head>
      <Main photoLocation={gallery ? "location" : "page"}>
        <div className="ph-no-capture">
          <header>
            <h1 className="mb-4 text-xl text-neutral-800 [font-variation-settings:'opsz'_32,_'wght'_500] dark:text-white sm:mb-0 sm:pb-6" data-gallery-title={gallery || undefined}>
              {title}
            </h1>
          </header>
          <section className="list-container photo-page-content">{children}</section>
        </div>
      </Main>
    </>
  )
}
