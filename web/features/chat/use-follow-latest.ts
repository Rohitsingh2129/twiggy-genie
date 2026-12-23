"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

const NEAR = 80; // px

/** Keeps a scroll area at its end while content arrives, but only if the reader
 *  is already there. `changes` is any value that is new when content is. */
export function useFollowLatest(changes: unknown, isStreaming: boolean, isEmpty: boolean) {
  const area = useRef<HTMLDivElement>(null);
  const isFollowing = useRef(true);
  const [isAway, setAway] = useState(false);

  const jump = useCallback(() => {
    isFollowing.current = true;
    if (area.current) area.current.scrollTop = area.current.scrollHeight;
  }, []);

  const onScroll = useCallback(() => {
    const { scrollTop, scrollHeight, clientHeight } = area.current!;
    isFollowing.current = scrollHeight - scrollTop - clientHeight < NEAR;
    setAway(!isFollowing.current);
  }, []);

  // A new question always comes into view, wherever the reader was.
  useLayoutEffect(() => { if (isStreaming) isFollowing.current = true; }, [isStreaming]);

  useLayoutEffect(() => {
    if (isEmpty) area.current?.scrollTo(0, 0);
    else if (isFollowing.current) jump();
  }, [changes, isEmpty, jump]);

  // The area shrinks when the composer grows or the phone keyboard opens.
  useLayoutEffect(() => {
    if (!area.current || isEmpty) return;
    const observer = new ResizeObserver(() => { if (isFollowing.current) jump(); });
    observer.observe(area.current);
    return () => observer.disconnect();
  }, [isEmpty, jump]);

  return { area, isAway: isAway && !isEmpty, onScroll, jump };
}
