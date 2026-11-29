import Head from 'next/head'
import type { ReactNode } from 'react'

import { ContentSection, Main } from '../Layouts'

export default function PhotoPage({ title = 'Photos', gallery, wide = false, children }: { title?: string; gallery?: boolean; wide?: boolean; children: ReactNode }) {
  return (
    <>
      <Head>
        <title>{title}</title>
        <meta name="robots" content="noindex, nofollow, noarchive" />
      </Head>
      <Main photoLocation={gallery ? "location" : "page"} footerRule={!wide} footerSpacing={wide ? "flush" : "default"}>
        <div className="ph-no-capture">
          <header>
            <h1 className="mb-4 text-xl text-neutral-800 [font-variation-settings:'opsz'_32,_'wght'_500] dark:text-white sm:mb-0 sm:pb-6" data-gallery-title={gallery || undefined}>
              {title}
            </h1>
          </header>
          <ContentSection className="photo-page-content" width={wide ? "wide" : "main"} rule={!wide} spacing={wide ? "flush" : "default"}>
            {children}
          </ContentSection>
        </div>
      </Main>
    </>
  )
}
