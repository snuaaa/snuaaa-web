export interface User {
  user_id: number;
  user_uuid: string;
  id?: string;
  username?: string;
  aaa_no?: string;
  nickname: string;
  col_no?: string;
  major?: string;
  email?: string;
  mobile?: string;
  introduction?: string;
  /** @deprecated use profile_url instead */
  profile_path: string;
  profile_url?: string;
  grade: number;
  level: number;
  login_at?: string;
  created_at?: string;
  deleted_at?: string;
}

export interface Category {
  category_id: string;
  board_id: string;
  category_name: string;
  category_color: string;
}

export interface Tag {
  tag_id: string;
  board_id: string;
  tag_name: string;
  tag_type: string;
}

export interface Board {
  board_id: string;
  board_name: string;
  board_type: 'N' | 'M' | 'A' | 'D' | 'E'; // TODO: fix magic characters
  board_desc: string;
  menu: number;
  order: number;
  lv_read: number;
  lv_write: number;
  lv_edit: number;
  tags: Tag[];
  categories: Category[];
}

export interface Content {
  content_id: number;
  content_uuid?: string;
  author_id?: number;
  board_id: string;
  category_id?: string;
  type?: string;
  title: string;
  text: string;
  view_num: number;
  comment_num: number;
  like_num: number;
  createdAt: string;
  updatedAt: string;
  board: Board;
  user: User;
  tags?: Tag[];
  category?: Category;
  attachedFiles?: File[];
}

export interface Album extends Content {
  album: {
    is_private: boolean;
    /** The cover photo's content_id, when one was picked. */
    tn_photo_id?: number | null;
    thumbnail: Photo;
  };
  children: Photo[];
}

export interface Photo extends Content {
  parent?: Album;
  photo: {
    file_path?: string;
    thumbnail_path?: string;
    img_url?: string;
    thumbnail_url?: string;
    location?: string;
    camera?: string;
    lens?: string;
    exposure_time?: string;
    focal_length?: string;
    f_stop?: string;
    iso?: string;
    date?: string;
  };
}

export interface File {
  file_id: number;
  parent_id: number;
  original_name: string;
  file_path: string;
  file_type: string;
  download_count: number;
}

export interface Exhibition extends Content {
  exhibition: {
    exhibition_no: number;
    slogan: string;
    date_start: Date;
    date_end: Date;
    place: string;
    poster_path: string;
    poster_thumbnail_path: string;
  };
}

export interface ExhibitPhoto extends Content {
  parent: Exhibition;
  exhibitPhoto: {
    exhibition_id: number;
    order: number;
    photographer_id: number;
    photographer: User;
    photographer_alt: string;
    file_path: string;
    thumbnail_path: string;
    location?: string;
    camera?: string;
    lens?: string;
    exposure_time?: string;
    focal_length?: string;
    f_stop?: string;
    iso?: string;
    date?: Date;
  };
}

export interface Comment {
  comment_id: number;
  comment_uuid: string;
  parent_id: number;
  author_id: number;
  text: string;
  like_num: number;
  createdAt: string;
  updatedAt: string;
  content: Content;
  user: User;
  parent_comment_id: number;
  children: Comment[];
  likeUsers: User[];
}

export enum EquipmentStatus {
  OK = 'OK',
  BROKEN = 'BROKEN',
  LOST = 'LOST',
  REPAIRING = 'REPAIRING',
  ETC = 'ETC',
}

export enum EquipmentRentStatus {
  RENTABLE = 'RENTABLE',
  RENTED = 'RENTED',
  UNRENTABLE = 'UNRENTABLE',
}

export interface Equipment {
  id: number;
  category_id: number;
  name: string;
  nickname: string;
  description: string;
  location: string;
  maker: string;
  status: EquipmentStatus;
  rent_status: EquipmentRentStatus;
  renter?: Pick<User, 'nickname'>;
  start_date?: string;
  end_date?: string;
  img_path: string;
  createdAt: string;
}

export interface EquipmentCategory {
  id: number;
  name: string;
}

export enum PenaltyStatus {
  NO_PENALTY = 'NOPENALTY',
  NEED_PAYMENT = 'NEEDPAYMENT',
  RECEIVED_PAYMENT = 'RECEIVEDPAYMENT',
}

export interface RentReturn {
  rent_id: number;
  photo_path: string;
  return_date: string;
  penalty_status: PenaltyStatus;
}

export interface Rent {
  id: number;
  start_date: string;
  end_date: string;
  rentReturn?: RentReturn;
  user: User;
}

export interface RentWithEquipment extends Rent {
  equipment: Pick<Equipment, 'id' | 'name' | 'nickname'>;
}

export interface MyRent {
  id: number;
  start_date: string;
  end_date: string;
  equipment: Equipment;
  rentReturn?: RentReturn;
}

export type ListResponse<T = unknown> = {
  count: number;
  rows: T[];
};

/** One officer role of a 기수, such as 관측부장 and who held it. */
export type OfficerRole = { role: string; names: string[] };

/** 역대 임원진: one 기수, its 회장 and the other roles in display order. */
export type OfficerGeneration = {
  generation: number;
  president: string;
  /** The 회장's account, for a 기수 started by 회기 넘기기; null otherwise. */
  president_uuid: string | null;
  roles: OfficerRole[];
  updated_at: string;
};

/** The body of `PUT officers/:generation`. */
export type OfficerInput = Pick<OfficerGeneration, 'president' | 'roles'>;

/** A member's mobile number, for 임원진 (`GET user/:uuid/contact`). */
export type MemberContact = {
  user_uuid: string;
  username: string;
  nickname: string;
  /** Null or empty when the member gave none. */
  mobile: string | null;
  /** When the member agreed to share it; null for members who joined before the consent. */
  privacy_agreed_at: string | null;
};

/** One month's server cost, taken from the AWS bill. */
export type ServerCost = {
  /** `YYYY-MM` */
  month: string;
  /** In won. */
  amount: number;
  note: string | null;
  /** The settlement that pays it back; null while it is unsettled. */
  settlement_id: number | null;
};

type SettlementMember = Pick<User, 'user_uuid' | 'username'>;

/** A 확인 요청 for costs that were paid back. */
export type ServerCostSettlement = {
  id: number;
  /** The 기수 that paid. */
  generation: number | null;
  /** Null for the ones brought over from the old sheet. */
  requested_by: SettlementMember | null;
  requested_at: string;
  confirmed_by: SettlementMember | null;
  /** Null until 운영진 confirm it. */
  confirmed_at: string | null;
};

/** 서버 비용 (`GET server-costs`), newest first. */
export type ServerCosts = {
  costs: ServerCost[];
  settlements: ServerCostSettlement[];
  /** Where to pay the costs back to. */
  account: string | null;
};
