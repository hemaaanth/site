import { defineConfig } from 'sanity'
import { structureTool } from 'sanity/structure'
import { presentationTool } from 'sanity/presentation'
import { schemaTypes } from './schemas'
import { assist } from '@sanity/assist'
import { locations, mainDocuments } from './lib/presentation/resolve'
import { photoIdPattern } from './lib/photo-format.mjs'

const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || 'ubrdxobo'
const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET || 'production'
const baseUrl = 'https://hem.so'

export default defineConfig({
  name: 'default',
  title: 'Hemanth\'s CMS',
  projectId,
  dataset,
  basePath: '/cms',
  plugins: [
    structureTool(),
    presentationTool({
      resolve: { locations, mainDocuments },
      previewUrl: {
        origin: baseUrl,
        previewMode: {
          enable: '/api/draft-mode/enable',
          disable: '/api/draft-mode/disable',
        },
      },
    }),
    assist({
      assist: {
        localeSettings: () => Intl.DateTimeFormat().resolvedOptions(),
        maxPathDepth: 4,
        temperature: 0.3
      },
    }),
  ],
  schema: {
    types: schemaTypes,
    templates: templates => templates.filter(template => template.schemaType !== 'photoGallery'),
  },
  document: {
    actions: (actions, context) => {
      if (context.schemaType !== 'photoGallery') return actions
      if (!photoIdPattern.test(context.documentId?.replace(/^drafts\./, '') ?? '') || context.releaseId) return []
      return actions.filter(action => ['publish', 'unpublish', 'discardChanges', 'delete'].includes(action.action ?? ''))
    },
  },
  form: {
    components: {
      portableText: {
        plugins: (props) =>
          props.renderDefault({
            ...props,
            plugins: {
              ...props.plugins,
              table: { enabled: true },
            },
          }),
      },
    },
  },
})
