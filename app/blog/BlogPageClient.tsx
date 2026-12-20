'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'

interface PostData {
  slug: string
  title: string
  subtitle?: string
  date: string
  featuredImage?: string
  excerpt: string
}

interface BlogPageClientProps {
  posts: PostData[]
}

export default function BlogPageClient({ posts }: BlogPageClientProps) {
  const [displayCount, setDisplayCount] = useState(7) // Show featured + 6 posts initially
  const pendingFocusSlugRef = useRef<string | null>(null)
  const linkRefs = useRef(new Map<string, HTMLAnchorElement>())

  const featuredPost = posts[0]
  const remainingPosts = posts.slice(1, displayCount)
  const hasMore = displayCount < posts.length

  // Keyboard activation only (native click detail 0 for Enter/Space): remember
  // the first newly added post so the committed render can focus it once.
  const handleLoadMore = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (event.detail === 0) {
      pendingFocusSlugRef.current = posts[displayCount]?.slug ?? null
    }
    setDisplayCount(prev => Math.min(prev + 6, posts.length))
  }

  useEffect(() => {
    const slug = pendingFocusSlugRef.current
    if (!slug) return
    pendingFocusSlugRef.current = null
    linkRefs.current.get(slug)?.focus()
  }, [displayCount])

  // Save the expanded list state on the current /blog/ history entry before
  // an unmodified same-tab primary activation of an article Link, so a
  // browser Back can restore the count and last-read position. Next
  // preserves custom history state on restoration and clears it on normal
  // pushes, so fresh/direct visits start at 7 again.
  const handleArticleClick = (event: React.MouseEvent<HTMLAnchorElement>, post: PostData) => {
    if (
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      event.defaultPrevented ||
      event.currentTarget.hasAttribute('target') ||
      event.currentTarget.hasAttribute('download') ||
      displayCount <= 7
    ) {
      return
    }
    try {
      window.history.replaceState(
        {
          ...(window.history.state ?? {}),
          ycseBlogList: {
            count: displayCount,
            slug: post.slug,
            top: event.currentTarget.getBoundingClientRect().top,
          },
        },
        ''
      )
    } catch {
      // Storage/history unavailable: degrade to the previous reset behavior.
    }
  }

  // Restore from this entry's history state on mount only (no SSR change:
  // the first render stays at 7). After the expanded DOM commits, correct
  // any lost position with one instant scoped delta if needed.
  useEffect(() => {
    const path = window.location.pathname.replace(/\/+$/, '') || '/'
    if (path !== '/blog') return
    let saved: unknown
    try {
      saved = (window.history.state as { ycseBlogList?: unknown } | null)?.ycseBlogList
    } catch {
      return
    }
    if (!saved || typeof saved !== 'object') return
    const { count, slug, top } = saved as { count?: unknown; slug?: unknown; top?: unknown }
    if (typeof count !== 'number' || !Number.isInteger(count) || count < 7 || count > posts.length) return
    setDisplayCount(count)
    if (typeof slug !== 'string' || !posts.some((post) => post.slug === slug)) return
    if (typeof top !== 'number' || !Number.isFinite(top)) return
    const frames: number[] = []
    let cancelled = false
    let attempts = 0
    const tryCorrect = () => {
      if (cancelled) return
      const el = linkRefs.current.get(slug)
      if (el) {
        const delta = el.getBoundingClientRect().top - top
        if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: 'instant' })
        // Keep the expanded count, but let the browser restore newer scroll
        // positions on subsequent visits to this entry.
        try {
          const state = window.history.state
          if (state?.ycseBlogList === saved) {
            window.history.replaceState({ ...state, ycseBlogList: { count } }, '')
          }
        } catch {
          // The position has already been restored even if history is read-only.
        }
        return
      }
      if (++attempts >= 30) return
      frames.push(requestAnimationFrame(tryCorrect))
    }
    frames.push(requestAnimationFrame(tryCorrect))
    return () => {
      cancelled = true
      frames.forEach((id) => cancelAnimationFrame(id))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div data-header-theme="light" className="min-h-screen bg-white">
      {/* Blog Posts Section */}
      <div className="page-shell pt-5 pb-[80px] md:pt-6 md:pb-[100px] lg:pt-8 lg:pb-[100px]">
        {posts.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-gray-500 text-[18px] leading-[27px]">
              아직 작성된 포스트가 없습니다. 곧 유용한 콘텐츠가 업로드됩니다!
            </p>
          </div>
        ) : (
          <>
            {/* Featured Post */}
            {featuredPost && (
              <Link
                href={`/blog/${featuredPost.slug}`}
                aria-label={featuredPost.title}
                ref={(node) => {
                  if (node) linkRefs.current.set(featuredPost.slug, node)
                  else linkRefs.current.delete(featuredPost.slug)
                }}
                onClick={(event) => handleArticleClick(event, featuredPost)}
                data-header-static-zone="true"
                className="group block mb-[80px] md:mb-[100px]"
              >
                <article className="bg-white">
                  <div className="flex flex-col">
                    {/* Featured Image */}
                    <div className="relative w-full h-[350px] md:h-[450px] lg:h-[550px] bg-gray-100 overflow-hidden rounded-[10px] mb-8">
                      {featuredPost.featuredImage ? (
                        <Image
                          src={featuredPost.featuredImage}
                          alt={featuredPost.title}
                          fill
                          className="object-cover"
                          sizes="(max-width: 1024px) 100vw, 1080px"
                          priority
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-gray-200 to-gray-300" />
                      )}
                    </div>
                    
                    {/* Content below image */}
                    <div className="flex flex-col">
                      <time className="type-h6 blog-list-meta font-num text-gray-500 mb-3">
                        {format(new Date(featuredPost.date), 'yyyy년 M월 d일', { locale: ko })}
                      </time>
                      
                      <h2 className="text-[24px] md:text-[28px] lg:text-[32px] font-medium mb-4 leading-[31.2px] md:leading-[36.4px] lg:leading-[41.6px] tracking-[-0.66px]">
                        {featuredPost.title}
                      </h2>
                      
                      {featuredPost.subtitle && (
                        <p className="blog-list-copy text-[18px] leading-[27px] text-gray-600 mb-4 font-light tracking-[-0.54px]">
                          {featuredPost.subtitle}
                        </p>
                      )}
                      
                      <p className="blog-list-copy text-[16px] lg:text-[18px] text-[#555555] line-clamp-3 font-light leading-[24px] lg:leading-[27px] tracking-[-0.54px]">
                        {featuredPost.excerpt}
                      </p>
                      
                      <div className="mt-6 text-[#3E86D9] font-medium text-[18px] leading-[23.4px] group-hover:underline">
                        자세히 읽기 →
                      </div>
                    </div>
                  </div>
                </article>
              </Link>
            )}

            {/* Remaining Posts Grid */}
            {remainingPosts.length > 0 && (
              <div className="mx-auto grid w-full max-w-[1080px] grid-cols-2 gap-4 mb-[40px] md:grid-cols-2 md:gap-10 lg:grid-cols-3 lg:mb-[50px]">
                {remainingPosts.map((post) => (
                  <Link
                    key={post.slug}
                    href={`/blog/${post.slug}`}
                    aria-label={post.title}
                    onClick={(event) => handleArticleClick(event, post)}
                    ref={(node) => {
                      if (node) linkRefs.current.set(post.slug, node)
                      else linkRefs.current.delete(post.slug)
                    }}
                    className="group scroll-mt-24 md:scroll-mt-28 scroll-mb-2"
                  >
                    <article className="bg-white h-full flex flex-col">
                      {/* Square Image */}
                      <div className="relative w-full aspect-square bg-gray-100 overflow-hidden rounded-[10px] mb-4">
                        {post.featuredImage ? (
                          <Image
                            src={post.featuredImage}
                            alt={post.title}
                            fill
                            className="object-cover group-hover:scale-105 transition-transform duration-300"
                            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 347px"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-gray-200 to-gray-300" />
                        )}
                      </div>
                      
                      {/* Content */}
                      <div className="flex-1 flex flex-col">
                        <time className="type-h6 blog-list-meta font-num text-gray-500 mb-1 md:mb-2">
                          {format(new Date(post.date), 'yyyy년 M월 d일', { locale: ko })}
                        </time>
                        
                        <h3 className="text-[14px] md:text-[20px] font-medium mb-1 md:mb-2 line-clamp-2 leading-[18.2px] md:leading-[26px] tracking-[-0.42px] md:tracking-[-0.54px] group-hover:text-[#3E86D9] transition-colors">
                          {post.title}
                        </h3>
                        
                        <p className="blog-list-copy text-[12px] md:text-[16px] text-[#555555] line-clamp-2 font-light leading-[18px] md:leading-[24px] tracking-[-0.36px] md:tracking-[-0.48px]">
                          {post.excerpt}
                        </p>
                      </div>
                    </article>
                  </Link>
                ))}
              </div>
            )}

            {/* Load More Button */}
            {hasMore && (
              <div className="mx-auto flex w-full max-w-[1080px] justify-center">
                <button
                  onClick={handleLoadMore}
                  className="cta-pill-button cta-pill-button-light relative border-border-gray2 border-solid hover:bg-black hover:text-white transition-all duration-300 group"
                >
                  <div className="flex items-center justify-center">
                    <span className="font-bold text-[18px] md:text-[22px] lg:text-[25px] leading-[23.4px] md:leading-[28.6px] lg:leading-[32.5px] tracking-[-0.54px] md:tracking-[-0.66px] lg:tracking-[-0.75px] text-center text-black group-hover:text-white transition-colors duration-300">
                      더보기
                    </span>
                  </div>
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
