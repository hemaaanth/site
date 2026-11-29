import { defineArrayMember, defineField, defineType } from 'sanity'

import { isPhotoSlug, maxGalleryPhotos, photoIdPattern, photoTeaserPattern } from '../lib/photo-format.mjs'

export default defineType({
  name: 'photoGallery',
  title: 'Photo Gallery',
  type: 'document',
  validation: rule => rule.custom((_value, context) => {
    const id = context.document?._id?.replace(/^drafts\./, '')
    return (id && photoIdPattern.test(id)) || 'Use the photo importer to create galleries.'
  }),
  fields: [
    defineField({ name: 'title', type: 'string', validation: rule => rule.required().max(160) }),
    defineField({
      name: 'slug',
      type: 'slug',
      options: { source: 'title', maxLength: 64 },
      validation: rule => rule.required().custom(value =>
        isPhotoSlug(value?.current) || 'Use lowercase letters, numbers, and hyphens.'),
    }),
    defineField({
      name: 'access',
      type: 'string',
      options: { list: [{ title: 'Public by link', value: 'public' }, { title: 'Password required', value: 'locked' }] },
      validation: rule => rule.required(),
    }),
    defineField({
      name: 'photos',
      type: 'array',
      validation: rule => rule.required().min(1).max(maxGalleryPhotos),
      of: [defineArrayMember({
        name: 'galleryPhoto',
        type: 'object',
        fields: [
          defineField({ name: 'alt', title: 'Alt text', type: 'string', validation: rule => rule.required().max(300) }),
          defineField({ name: 'asset', type: 'string', readOnly: true, hidden: true }),
          defineField({ name: 'width', type: 'number', readOnly: true, hidden: true }),
          defineField({ name: 'height', type: 'number', readOnly: true, hidden: true }),
          defineField({ name: 'widths', type: 'array', of: [{ type: 'number' }], readOnly: true, hidden: true }),
          defineField({ name: 'blur', type: 'text', readOnly: true, hidden: true }),
          defineField({ name: 'teaser', type: 'string', readOnly: true, hidden: true,
            validation: rule => rule.regex(photoTeaserPattern) }),
        ],
        preview: { select: { title: 'alt' } },
      })],
      options: { disableActions: ['add', 'duplicate'] },
    }),
  ],
})
