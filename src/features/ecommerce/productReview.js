// ecommerce_products_t.master_review_status -- every product an org admin or vendor adds
// starts 'pending' and stays hidden from customers until SuperMart > Product Approvals
// approves it (uapi ecommerceModel.customerVisible). NULL (copied from Master Data) and
// 'approved' are both live, so they get no label at all.
const REVIEW_LABELS = {
  pending: { text: 'Waiting for approval', bg: '#FFF3E0', color: '#E65100' },
  rejected: { text: 'Not approved', bg: '#FEECEC', color: '#D32F2F' },
};

export const reviewBadge = (status) => REVIEW_LABELS[status] || null;
