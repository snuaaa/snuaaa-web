import { FC } from 'react';
import { useParams } from '@tanstack/react-router';

import PostBoard from '~/components/Board/PostBoard';
import DocuBoard from '~/components/Board/DocuBoard';
import ExhibitBoard from '~/components/Board/ExhibitBoard';
import { BoardSkeleton } from '~/components/Common/PageSkeletons';
import Memory from '~/components/Board/Memory';
import AstroPhoto from '~/components/Board/AstroPhoto';
import { useBoards } from '~/hooks/queries/useBoardQueries';

const BoardPage: FC = () => {
  const boardContext = useBoards();
  const { board_id } = useParams({ from: '/board/$board_id' });

  const boardInfo = boardContext.boardsInfo.find(
    (board) => board.board_id === board_id,
  );

  if (!boardInfo) {
    return <BoardSkeleton />;
  }

  switch (boardInfo.board_type) {
    case 'N':
      return <PostBoard boardInfo={boardInfo} />;
    case 'M':
      return <Memory boardInfo={boardInfo} />;
    case 'A':
      return <AstroPhoto boardInfo={boardInfo} />;
    case 'D':
      return <DocuBoard boardInfo={boardInfo} />;
    case 'E':
      return <ExhibitBoard boardInfo={boardInfo} />;
  }
};

export default BoardPage;
