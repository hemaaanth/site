import Head from 'next/head'

export default function Photos() {
  return (
    <main className="photo-page photo-page-compact ph-no-capture">
      <Head>
        <title>Photos</title>
        <meta name="robots" content="noindex, nofollow, noarchive" />
      </Head>
      <h1>Photos</h1>
      <p>Each photo gallery has its own link. Some galleries require a password.</p>
    </main>
  )
}
