export interface RatingValues {
  communication: number;
  qualityOfWork: number;
  ownership: number;
  teamwork: number;
  punctuality: number;
}

const CATEGORY_LABELS: Record<keyof RatingValues, string> = {
  communication: 'Communication',
  qualityOfWork: 'Quality of Work',
  ownership:     'Ownership',
  teamwork:      'Teamwork',
  punctuality:   'Punctuality',
};

export default function ReviewRatingBars({ ratings }: { ratings?: Partial<RatingValues> }) {
  return (
    <div className="review-ratings-grid">
      {(Object.keys(CATEGORY_LABELS) as Array<keyof RatingValues>).map((key) => {
        const val = ratings?.[key] ?? 0;
        return (
          <div key={key} className="review-rating-item">
            <span className="review-rating-label">{CATEGORY_LABELS[key]}</span>
            <div className="review-rating-bar-wrap">
              <div className="review-rating-bar">
                <div 
                  className="review-rating-fill" 
                  style={{ width: `${(val / 5) * 100}%` }}
                ></div>
              </div>
              <span className="review-rating-val">{val}/5</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
