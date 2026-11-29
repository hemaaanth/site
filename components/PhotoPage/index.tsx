import Head from 'next/head'
import type { ReactNode } from 'react'

import { Main } from '../Layouts'

export default function PhotoPage({ title = 'Photos', children }: { title?: string; children: ReactNode }) {
  return (
    <>
      <Head>
        <title>{title}</title>
        <meta name="robots" content="noindex, nofollow, noarchive" />
      </Head>
      <Main>
        <div className="ph-no-capture">
          <header>
            <h1 className="mb-4 text-xl text-neutral-800 [font-variation-settings:'opsz'_32,_'wght'_500] dark:text-white sm:mb-0 sm:pb-6">
              {title}
            </h1>
          </header>
          <section className="list-container">
            <div className="list-content-wide min-w-0">{children}</div>
          </section>
        </div>
      </Main>
    </>
  )
}
