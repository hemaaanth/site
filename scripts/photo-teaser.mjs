export async function photoTeaser(original) {
  const pixels = await original.clone().resize(4, 4, { fit: 'fill', kernel: 'linear' })
    .flatten({ background: '#888' }).toColourspace('srgb').raw().toBuffer()
  return Array.from(pixels, channel => (channel >> 4).toString(16)).join('')
}
