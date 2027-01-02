import { Metadata } from 'next'
import { VideoView, videoMetadata } from '@/components/VideoView'

type Props = {
  params: Promise<{ id: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params
  return videoMetadata(id, 'th')
}

export default async function ThaiVideoPage({ params }: Props) {
  const { id } = await params
  return <VideoView id={id} lang="th" />
}
