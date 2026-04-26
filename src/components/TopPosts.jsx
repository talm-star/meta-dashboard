import { topPosts } from '../data/sampleData'

export default function TopPosts() {
  return (
    <div className="chart-card">
      <h3 className="chart-title">Top Performing Posts</h3>
      <div className="posts-table-wrapper">
        <table className="posts-table">
          <thead>
            <tr>
              <th>Post</th>
              <th>Date</th>
              <th>Likes</th>
              <th>Comments</th>
              <th>Reach</th>
              <th>Engagement</th>
            </tr>
          </thead>
          <tbody>
            {topPosts.map(post => (
              <tr key={post.id}>
                <td className="post-cell">
                  <img src={post.thumbnail} alt="post" className="post-thumb" />
                  <span className="post-caption">{post.caption}</span>
                </td>
                <td>{post.date}</td>
                <td>{post.likes.toLocaleString()}</td>
                <td>{post.comments.toLocaleString()}</td>
                <td>{post.reach.toLocaleString()}</td>
                <td>
                  <span className="engagement-badge">{post.engagementRate}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
